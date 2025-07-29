import { Page, Locator } from '@playwright/test';

export async function clickAndVerifyDomChange(
  page: Page,
  locator: Locator,
  options?: { timeout?: number; retries?: number }
): Promise<void> {
  const timeout = options?.timeout ?? 10000;
  const retries = options?.retries ?? 1;

  for (let attempt = 1; attempt <= retries; attempt++) {
    console.log(`🔁 Click attempt ${attempt}/${retries}`);

    // Step 1: Get DOM snapshot before click
    const beforeDom = await page.content();

    // Step 2: Perform click using native click
    const handle = await locator.elementHandle();
    if (!handle) throw new Error("❌ Element handle not found for clicking");

    await page.evaluate(el => (el as HTMLElement).click(), handle);


    // Step 3: Wait for changes to settle
    await page.waitForTimeout(3000); // or waitForSelector(...) if you know the next element

    // Step 4: Get DOM snapshot after click
    const afterDom = await page.content();

    // Step 5: Compare DOMs
    if (beforeDom !== afterDom) {
      console.log('✅ DOM has changed after click. Proceeding...');
      return;
    } else {
      console.warn('⚠️ DOM did not change after click.');
    }
  }

  throw new Error('❌ DOM did not change after click. Navigation may have failed.');
}
