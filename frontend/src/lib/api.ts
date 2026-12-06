const BASE = "/api/v1";

async function handle(res: Response) {
  if (!res.ok) {
    let detail: unknown = res.statusText;
    try { const b = await res.json(); detail = b.detail ?? b; } catch {}
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res.json();
}

export async function uploadDocument(file: File) {
  const form = new FormData();
  form.append("file", file);
  return handle(await fetch(`${BASE}/documents/upload`, { method: "POST", body: form }));
}

export async function listDocuments() {
  return handle(await fetch(`${BASE}/documents`));
}

export async function query(question: string, topK?: number) {
  return handle(await fetch(`${BASE}/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, top_k: topK }),
  }));
}

export async function agentsQuery(question: string, topK?: number) {
  return handle(await fetch(`${BASE}/agents/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, top_k: topK }),
  }));
}