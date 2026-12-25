import { searchProducts } from "./cubis-product-search.mjs?v=20261225-8";

let documents = [];
self.addEventListener("message", ({ data }) => {
  if (data.type === "INIT") {
    documents = data.products;
    self.postMessage({ type: "READY", count: documents.length });
  } else if (data.type === "SEARCH") {
    const ids = searchProducts(documents, data.query).slice(0, data.limit ?? 8).map(p => p.id);
    self.postMessage({ type: "RESULT", requestId: data.requestId, ids });
  }
});
