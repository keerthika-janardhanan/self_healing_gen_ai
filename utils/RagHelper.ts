// // RagHelper.ts
// import OpenAI from 'openai';
// import crypto from 'crypto';
// import dotenv from 'dotenv';

// dotenv.config();

// export interface EmbeddedChunk {
//   id: string;
//   text: string;
//   vector: number[];
// }

// export class RagHelper {
//   private openai: OpenAI;
//   private embeddedChunks: EmbeddedChunk[] = [];
//   private chatModel: string;
//   private embeddingModel: string;

//   constructor() {
//     const apiKey = process.env.AZURE_OPENAI_API_KEY!;
//     const endpoint = process.env.AZURE_OPENAI_ENDPOINT!;
//     const apiVersion = process.env.AZURE_OPENAI_API_VERSION!;
//     this.chatModel = process.env.AZURE_OPENAI_DEPLOYMENT_NAME!;
//     this.embeddingModel = process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME!;

//     this.openai = new OpenAI({
//       apiKey,
//       baseURL: `${endpoint}/openai`,
//       defaultHeaders: {
//         'api-key': apiKey,
//       },
//       defaultQuery: {
//         'api-version': apiVersion,
//       },
//     });
//   }

//   private hashText(text: string): string {
//     return crypto.createHash('sha256').update(text).digest('hex');
//   }

//   private cosineSimilarity(a: number[], b: number[]): number {
//     const dot = a.reduce((acc, v, i) => acc + v * b[i], 0);
//     const normA = Math.sqrt(a.reduce((acc, v) => acc + v * v, 0));
//     const normB = Math.sqrt(b.reduce((acc, v) => acc + v * v, 0));
//     return dot / (normA * normB);
//   }

//   chunkDom(dom: string, maxChunkSize = 2000): string[] {
//     const chunks: string[] = [];
//     let start = 0;
//     while (start < dom.length) {
//       const end = Math.min(dom.length, start + maxChunkSize);
//       chunks.push(dom.slice(start, end));
//       start = end;
//     }
//     return chunks;
//   }

//   async embedAndStoreChunks(chunks: string[]) {
//     this.embeddedChunks = [];

//     for (const chunk of chunks) {
//       const id = this.hashText(chunk);
//       const embeddingResp = await this.openai.embeddings.create({
//         model: this.embeddingModel,
//         input: chunk,
//       });
//       const vector = embeddingResp.data[0].embedding;

//       this.embeddedChunks.push({ id, text: chunk, vector });
//     }
//   }

//   async findRelevantChunk(query: string): Promise<EmbeddedChunk | null> {
//     if (this.embeddedChunks.length === 0) return null;

//     const embeddingResp = await this.openai.embeddings.create({
//       model: this.embeddingModel,
//       input: query,
//     });
//     const queryVec = embeddingResp.data[0].embedding;

//     let bestScore = -Infinity;
//     let bestChunk: EmbeddedChunk | null = null;

//     for (const chunk of this.embeddedChunks) {
//       const score = this.cosineSimilarity(chunk.vector, queryVec);
//       if (score > bestScore) {
//         bestScore = score;
//         bestChunk = chunk;
//       }
//     }
//     return bestChunk;
//   }

//   async askSelectorSuggestion(selector: string, chunk: EmbeddedChunk): Promise<string> {
//     const prompt = `
// You are a Playwright automation assistant.
// A UI selector failed: "${selector}"

// Here is the relevant DOM snippet:

// ${chunk.text}

// Suggest a robust Playwright selector for the element.
// Return only JSON like: { "suggested_selector": "..." }
// `;

//     const completion = await this.openai.chat.completions.create({
//       model: this.chatModel,
//       messages: [
//         { role: 'system', content: 'You are an expert automation assistant.' },
//         { role: 'user', content: prompt },
//       ],
//     });

//     const raw = completion.choices[0].message.content || '';
//     try {
//       const jsonText = raw.replace(/```json|```/g, '').trim();
//       const parsed = JSON.parse(jsonText);
//       return parsed.suggested_selector || '';
//     } catch {
//       throw new Error('Failed to parse GPT response as JSON');
//     }
//   }
// }
