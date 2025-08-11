// import os
// from langchain.vectorstores import FAISS
// from langchain.embeddings import OpenAIEmbeddings
// from langchain.schema import Document
// from typing import List, Optional
// import hashlib

// class EmbeddingManager:
//     def __init__(self, index_path: str = "./faiss_index"):
//         self.index_path = index_path

//         self.embeddings = OpenAIEmbeddings(
//             deployment=os.getenv("AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME"),
//             model="text-embedding-ada-002",
//             openai_api_base=os.getenv("AZURE_OPENAI_ENDPOINT"),
//             openai_api_type="azure",
//             openai_api_version="2024-05-01-preview",
//             openai_api_key=os.getenv("AZURE_OPENAI_API_KEY"),
//         )

//         if os.path.exists(index_path):
//             self.vectorstore = FAISS.load_local(index_path, self.embeddings)
//         else:
//             self.vectorstore = None  # Lazy init on first add

//     def chunk_dom(self, dom: str, chunk_size: int = 100000, overlap: int = 2000) -> List[str]:
//         chunks = []
//         i = 0
//         while i < len(dom):
//             end = min(i + chunk_size, len(dom))
//             chunks.append(dom[i:end])
//             i += chunk_size - overlap
//         return chunks

//     def add_dom_chunks(self, dom_chunks: List[str]):
//         documents = [Document(page_content=chunk) for chunk in dom_chunks]

//         if self.vectorstore:
//             self.vectorstore.add_documents(documents)
//         else:
//             self.vectorstore = FAISS.from_documents(documents, self.embeddings)

//         self.vectorstore.save_local(self.index_path)

//     def find_similar_chunk(self, failed_html: str, top_k: int = 3) -> Optional[str]:
//         if not self.vectorstore:
//             print("⚠️ No vectorstore loaded.")
//             return None

//         try:
//             results = self.vectorstore.similarity_search(failed_html, k=top_k)
//             return results[0].page_content if results else None
//         except Exception as e:
//             print(f"❌ Error in similarity search: {e}")
//             return None

//     def hash_text(self, text: str) -> str:
//         return hashlib.sha256(text.encode("utf-8")).hexdigest()
