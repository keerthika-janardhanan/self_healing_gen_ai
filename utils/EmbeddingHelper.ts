// EmbeddingHelper.ts
import OpenAI from "openai";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { IndexFlatL2 } from "faiss-node";

dotenv.config();

export class EmbeddingHelper {
  private openai: OpenAI;
  private index: IndexFlatL2;
  private chunkMap: Map<number, string> = new Map();
  private dim: number = 1536; // Adjust based on your embedding model
  private indexPath: string;

  constructor(indexFilePath: string = "./vector_index.faiss") {
    this.openai = new OpenAI({
      apiKey: process.env.AZURE_OPENAI_API_KEY,
      baseURL: `${process.env.AZURE_OPENAI_ENDPOINT}/openai/deployments/${process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME}`,
      defaultQuery: {
        "api-version": process.env.AZURE_OPENAI_API_VERSION || "2024-05-01-preview",
      },
    });
    this.indexPath = path.resolve(indexFilePath);

    if (fs.existsSync(this.indexPath)) {
      console.info(`📁 Loading FAISS index from ${this.indexPath}`);
      this.index = IndexFlatL2.read(this.indexPath);
      this.loadChunkMap();
    } else {
      console.info(`🆕 Creating new FAISS index`);
      this.index = new IndexFlatL2(this.dim);
    }
  }

  private saveIndex() {
    this.index.write(this.indexPath);
    this.saveChunkMap();
    console.info(`💾 FAISS index saved to ${this.indexPath}`);
  }

  private saveChunkMap() {
    const mapPath = this.indexPath + ".map.json";
    fs.writeFileSync(mapPath, JSON.stringify(Object.fromEntries(this.chunkMap), null, 2));
  }

  private loadChunkMap() {
    const mapPath = this.indexPath + ".map.json";
    if (fs.existsSync(mapPath)) {
      const data = JSON.parse(fs.readFileSync(mapPath, "utf-8"));
      Object.entries(data).forEach(([k, v]) => {
        this.chunkMap.set(Number(k), v as string);
      });
    }
  }

  private async createEmbedding(text: string): Promise<number[]> {
    const response = await this.openai.embeddings.create({
      model: process.env.AZURE_OPENAI_EMBEDDING_NAME || "text-embedding-3-small",
      input: text,
    });
    return response.data[0].embedding;
  }

async addChunks(chunks: string[]) {
  const embeddings: number[] = [];
  for (const chunk of chunks) {
    const emb = await this.createEmbedding(chunk);
    embeddings.push(...emb);
    this.chunkMap.set(this.chunkMap.size, chunk);
  }
  this.index.add(embeddings);
  this.saveIndex();
}

async getTopRelevantChunks(query: string, topK: number = 5): Promise<string[]> {
  if (this.index.ntotal() === 0) {
    console.warn("⚠️ FAISS index is empty — no chunks to search.");
    return [];
  }

  const queryEmbedding = await this.createEmbedding(query);
  const { distances, labels } = this.index.search(queryEmbedding, topK);

  return labels
    .map((id: number, i: number) => ({
      chunk: this.chunkMap.get(id) || "",
      distance: distances[i],
    }))
    .filter(c => c.chunk)
    .sort((a, b) => a.distance - b.distance)
    .map(c => c.chunk);
}
}
