# Enterprise Document Q&A (RAG + Agent Workflow)

Upload PDF, TXT, CSV or Excel files and ask questions in natural language. Answers are grounded in your documents and come with citations. A FastAPI backend ingests and indexes files into a vector store; a four-step agent workflow (Planner, Retriever, Reasoner, Validator) handles questions that need more care than a single retrieval pass.

**Stack:** Python, FastAPI, ChromaDB, SQLite, LangChain core, OpenAI-compatible LLM and embeddings, React + TypeScript + Vite + Tailwind.

---

## What I built

> **TODO before publishing: replace this section with your own, specific list.** Interviewers read it first. Be exact about what is yours and what came from the course starter. Example format:

- Built by me: [e.g. ingestion pipeline for CSV/Excel with row and sheet metadata, chunking with overlap, the Validator agent's citation check, the pytest suite]
- Adapted from the course starter: [e.g. frontend layout, sample documents in `data_to_upload/`]
- Changed or extended: [e.g. swapped in local sentence-transformers embeddings, added file-size and type validation]

---

## How it works

```mermaid
flowchart LR
    U[Browser: React SPA] -->|REST /api/v1| API[FastAPI]
    API --> ING[Ingestion: parse, chunk, embed]
    ING --> VS[(ChromaDB vectors)]
    ING --> DB[(SQLite metadata)]
    API --> RAG[RAG path]
    API --> AG[Agent path]
    RAG --> VS
    AG --> VS
    RAG --> LLM[LLM]
    AG --> LLM
```

**Ingestion** (`POST /documents/upload`): validate type and size, parse the file (PDF via pdfplumber, CSV via pandas, Excel via openpyxl, TXT), split into overlapping chunks (default 1000 characters, 200 overlap) with page, sheet or row metadata, embed each chunk, and store the vectors in ChromaDB and the document record in SQLite.

**Two ways to ask a question:**

| Path | Endpoint | Use it for |
|---|---|---|
| RAG | `POST /api/v1/query` | Single-document, direct questions. One retrieval, one LLM call, answer with citations. |
| Agent workflow | `POST /api/v1/agents/query` | Questions that combine several documents or need a grounding check. |

**Agent workflow:**

```mermaid
flowchart TB
    Q[Question] --> P[Planner: safety check, needs retrieval?, planned query]
    P -->|retrieval needed| R[Retriever: top-k vector search]
    P -->|not needed| E[Early return with explanation]
    R --> S[Reasoner: build context, LLM answer with citations]
    S --> V[Validator: citations present and grounded in chunks]
    V --> A[Answer + support status + execution summary]
```

The execution summary (planned query, chunks retrieved, validation result) is returned to the UI so you can see why an answer was given.

## Design decisions

| Decision | Why |
|---|---|
| Chunk size 1000 / overlap 200 (configurable) | Keeps each chunk about a paragraph or two while avoiding cut-off facts at boundaries. [add your own result if you tested alternatives] |
| Top-k = 5 (configurable) | Enough context to combine facts across documents without filling the prompt with noise. |
| Separate Validator step | Catches answers with no supporting chunk before they reach the user, and returns "insufficient evidence" instead of guessing. |
| SQLite for metadata, ChromaDB for vectors | Simple local setup; each store does one job. Swappable for Postgres and a hosted vector DB. |
| Local embeddings option | Lets the system run without sending document text to an external embedding API (`USE_LOCAL_EMBEDDINGS=true`). |

## Safety and reliability

- File type and size validation (default maximum 25 MB)
- Retrieved text is sanitized before it is put in the prompt, to reduce prompt-injection risk from document content
- If retrieval finds nothing relevant, the system says so rather than answering from model memory
- Settings come from environment variables; no keys in the code

## API

All routes are under `/api/v1`. Interactive docs are at `/docs`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/documents/upload` | Upload a document (multipart) |
| GET | `/documents` | List documents and ingestion status |
| GET | `/documents/{id}` | Document metadata |
| POST | `/query` | RAG question |
| POST | `/agents/query` | Agent-workflow question |

Example:

```bash
curl -X POST http://localhost:8000/api/v1/agents/query \
  -H "Content-Type: application/json" \
  -d '{"question": "Which support issues could affect the AI products?"}'
```
## Quick start

**Requirements:** Python 3.9+, Node 18+, an OpenAI-compatible API key (or `USE_LOCAL_EMBEDDINGS=true` plus a compatible LLM endpoint).

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp ../.env.example .env                                # set OPENAI_API_KEY
mkdir -p data/uploads data/chroma
uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev
```

Or with Docker: `cp .env.example .env && docker compose up --build`.

Then upload the files from `data_to_upload/`, wait for status **completed** on the Documents page, and ask a question on the Ask page. Turn on **Use agent workflow** for multi-document questions.

## Configuration

| Variable | Description | Default |
|---|---|---|
| `OPENAI_API_KEY` | API key | none |
| `OPENAI_API_BASE` | Custom OpenAI-compatible base URL | none |
| `LLM_MODEL` | Chat model | `gpt-4o-mini` |
| `EMBEDDING_MODEL` | Embedding model | `text-embedding-3-small` |
| `USE_LOCAL_EMBEDDINGS` | Use sentence-transformers instead of the API | `false` |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | Chunking | `1000` / `200` |
| `TOP_K_RETRIEVE` | Chunks retrieved per question | `5` |
| `MAX_FILE_SIZE_MB` | Upload limit | `25` |
| `UPLOAD_DIR` / `CHROMA_PERSIST_DIR` | Storage paths | `data/uploads` / `data/chroma` |

## Tests

```bash
cd backend && pytest -v
```
## Project structure

```
backend/app/
  api/routes/   health, documents, query
  agents/       planner, retriever, reasoner, validator, orchestrator
  rag/          single-pass RAG pipeline
  services/     parsing, chunking, embedding, vector store, ingestion
  db/           SQLite metadata
  utils/        security and file validation
frontend/src/   pages (Upload, Documents, Ask), components, API client
docs/           architecture and API notes
```

## Limitations and next steps

- Quality depends on the LLM and embedding model; I have not tested very large collections (thousands of documents).
- Tables inside PDFs are parsed as text, which can lose structure.
- Ingestion runs inside the request; a background queue would keep uploads responsive for large files.
- No user authentication or per-user document isolation yet.
- Next: background ingestion with a task queue, hybrid keyword + vector search, re-ranking, an automated evaluation run in CI, and authentication.
