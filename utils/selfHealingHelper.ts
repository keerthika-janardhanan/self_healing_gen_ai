// SelfHealingHelper.ts
import { Page, Locator } from '@playwright/test';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import fs from 'fs';
import crypto from 'crypto';
import { EmbeddingHelper } from './EmbeddingHelper';


dotenv.config();

export class SelfHealingHelper {
  readonly page: Page;
  readonly openai: OpenAI;
  private selectorCache: Map<string, any>;
  private cacheFilePath = './selector-cache.json';
  private embeddingHelper: EmbeddingHelper;

  constructor(page: Page) {
    this.page = page;
    this.embeddingHelper = new EmbeddingHelper(); 
    this.openai = new OpenAI({
      apiKey: process.env.AZURE_OPENAI_API_KEY,
      baseURL: `${process.env.AZURE_OPENAI_ENDPOINT}/openai/deployments/${process.env.AZURE_OPENAI_DEPLOYMENT_NAME}`,
      defaultQuery: {
        "api-version": process.env.AZURE_OPENAI_API_VERSION || "2024-05-01-preview",
      },
    });
    this.selectorCache = new Map();

    if (fs.existsSync(this.cacheFilePath)) {
      const raw = fs.readFileSync(this.cacheFilePath, 'utf-8');
      const obj = JSON.parse(raw);
      Object.entries(obj).forEach(([key, value]) => {
        this.selectorCache.set(key, value);
      });
    }
  }

  private saveCacheToFile() {
    fs.writeFileSync(this.cacheFilePath, JSON.stringify(Object.fromEntries(this.selectorCache), null, 2));
  }

  private async getDomSnapshotAndHash(): Promise<{ html: string; hash: string }> {
    const html = await this.page.content();
    const MAX_LENGTH = 3000000;
    const trimmed = html.length > MAX_LENGTH ? html.substring(0, MAX_LENGTH) : html;
    const hash = crypto.createHash('sha256').update(trimmed).digest('hex');
    return { html: trimmed, hash };
  }

  private chunkDom(dom: string, chunkSize: number = 100000, overlap: number = 2000): string[] {
    const chunks: string[] = [];
    let i = 0;
    while (i < dom.length) {
      const end = Math.min(i + chunkSize, dom.length);
      chunks.push(dom.slice(i, end));
      i += chunkSize - overlap;
    }
    return chunks;
  }

  private async getAiSuggestedSelector(
    selectors: string[],
    domHtml: string,
    attempt: number,
    previousFailures: string[]
  ): Promise<string> {
    const response = await this.openai.chat.completions.create({
      model: process.env.AZURE_OPENAI_DEPLOYMENT_NAME || 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a Playwright automation assistant. Suggest robust, visible, and reliable selectors.'
        },
        {
          role: 'user',
          content: `I am trying to locate an element on a dynamic web page for UI automation using Playwright.

The following selectors have failed: [${selectors.join(', ')}].

I need you to analyze the current page DOM and do the following:

1. Identify the most likely element that matches the **intent** of the following selectors:
   - [${selectors.join(', ')}]

2. Extract and clearly return:
- **Tag name**
- **All attributes**
- **Visible text content**
- **Parent element**
- **Sibling elements**

3. Return a **reliable Playwright-compatible selector**, prioritized by:
- ✅ Stable ID
- ✅ XPath
- ✅ 'text=...'(if unique)
- ✅ getByRole()

Return in this JSON format:

{
  "tag_name": "...",
  "attributes": { ... },
  "visible_text": "...",
  "parent": { "tag_name": "...", "attributes": { ... } },
  "siblings": [ { "tag_name": "...", "attributes": { ... } }, ... ],
  "suggested_selector": "..."
}

Here is a snapshot of the current page DOM:
${domHtml}

Only return the final JSON object.`
        }
      ]
    });

    return response.choices[0].message.content?.trim() || '';
  }

  async findLocator(selectors: string[], timeout: number = 10000, aiRetries: number = 5): Promise<Locator> {
    const primarySelector = selectors[0];
    const cached = this.selectorCache.get(primarySelector);

    if (cached?.selector) {
      console.info(`Using cached selector for "${primarySelector}": ${cached.selector}`);
      const cachedLocator = this.page.locator(cached.selector);
      try {
        await cachedLocator.waitFor({ state: 'visible', timeout });
        return cachedLocator;
      } catch {
        console.warn(`Cached selector failed: ${cached.selector}`);
      }
    }

    for (const sel of selectors) {
      const locator = this.page.locator(sel);
      try {
        await locator.waitFor({ state: 'visible', timeout });
        return locator;
      } catch {
        console.warn(`❌ Selector failed: ${sel}`);
      }
    }

    const failedAiSelectors = new Set<string>();

    for (let attempt = 0; attempt < aiRetries; attempt++) {
      console.info(`🔁 AI attempt ${attempt + 1}/${aiRetries}`);
      try {
        await this.page.reload({ waitUntil: 'domcontentloaded' });
        await this.page.waitForLoadState('networkidle');

        const { html: domHtml, hash: domHash } = await this.getDomSnapshotAndHash();
        fs.writeFileSync(`./dom-snapshot-attempt-${attempt + 1}.html`, domHtml);
        console.info(`entire dom content stored in the file dom-snapshot-attempt-${attempt + 1}`);

        const domChunks = this.chunkDom(domHtml, 100000, 2000);

        // The "query" here is based on failed selectors + intent
        const queryText = `Failed selectors: ${selectors.join(", ")}. Please help find the correct selector.`;
        const topChunks = await this.embeddingHelper.getTopRelevantChunks(queryText, 5);

        console.info(`🎯 Selected top ${topChunks.length} most relevant chunks from ${domChunks.length} total.`);

        let aiSelectorResult: any = null;
        for (const [i, chunk] of topChunks.entries()) {
          console.info(`📦 Processing relevant chunk ${i + 1}/${topChunks.length}`);
          const aiResponse = await this.getAiSuggestedSelector(selectors, chunk, attempt, Array.from(failedAiSelectors));
          const cleaned = aiResponse.replace(/```[a-z]*\n?|```/g, '');
          let parsed;
          try {
            parsed = JSON.parse(cleaned);
          } catch {
            console.warn(`⚠️ Failed to parse JSON in chunk ${i + 1}`);
            continue;
          }

          const selector = parsed?.suggested_selector;
          if (selector && typeof selector === 'string' && !failedAiSelectors.has(selector)) {
            aiSelectorResult = { selector, parsed };
            break;
          }
        }

        if (!aiSelectorResult) {
          console.warn("⚠️ All chunks processed, no selector found.");
          continue;
        }

        const { selector } = aiSelectorResult;
        const locator = this.page.locator(selector);

        try {
          await locator.waitFor({ state: 'visible', timeout });
          this.selectorCache.set(primarySelector, {
            selector,
            aiModel: process.env.AZURE_OPENAI_DEPLOYMENT_NAME || 'gpt-4o',
            createdAt: new Date().toISOString(),
            domHash,
          });
          this.saveCacheToFile();
          console.info(`✅ AI selector succeeded: ${selector}`);
          return locator;
        } catch {
          console.warn(`❌ AI selector failed at runtime: ${selector}`);
          failedAiSelectors.add(selector);
        }
      } catch (err) {
        console.warn(`❌ AI fallback failed: ${(err as Error).message}`);
      }
    }

    throw new Error(`❌ Element not found with any selectors after ${aiRetries} AI attempts.`);
  }

  async click(selectors: string[], timeout: number = 10000): Promise<void> {
    const locator = await this.findLocator(selectors, timeout);
    await locator.click({ force: true });
    await this.page.waitForLoadState('networkidle');
    console.info("✅ Click successful.");
  }

  async fillText(selectors: string[], text: string, timeout: number = 10000): Promise<void> {
    const locator = await this.findLocator(selectors, timeout);
    await locator.fill('');
    await locator.fill(text);
  }

  async type(selectors: string[], text: string, timeout: number = 10000): Promise<void> {
    const locator = await this.findLocator(selectors, timeout);
    await locator.fill('');
    await locator.type(text, { delay: 100 });
    await locator.press('Enter');
  }

  async press(selectors: string[], key: string, timeout: number = 10000): Promise<void> {
    const locator = await this.findLocator(selectors, timeout);
    await locator.press(key);
  }

  async dblclick(selectors: string[], timeout: number = 10000): Promise<void> {
    const locator = await this.findLocator(selectors, timeout);
    await locator.scrollIntoViewIfNeeded();
    await this.page.waitForTimeout(5000);

    const beforeDom = await this.page.content();
    const handle = await locator.elementHandle();
    if (!handle) throw new Error('❌ ElementHandle not found');

    await this.page.evaluate(el => el instanceof HTMLElement && el.click(), handle);
    await locator.dblclick({ timeout });
    await this.page.waitForTimeout(3000);

    const afterDom = await this.page.content();
    if (beforeDom !== afterDom) {
      console.info(`✅ DOM changed after double click.`);
    } else {
      throw new Error('❌ DOM unchanged after double click.');
    }
  }

  async selectAutocompleteOption(selectors: string[], input: string, timeout: number = 10000): Promise<void> {
    const field = await this.findLocator(selectors, timeout);
    await field.click();
    await field.fill('');
    await field.type(input, { delay: 100 });
    await field.press('ArrowDown');
    await this.page.waitForTimeout(1000);
    await field.press('Enter');
    await this.page.waitForLoadState('networkidle');
  }
}
