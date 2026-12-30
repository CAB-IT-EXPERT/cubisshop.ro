import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { breadcrumbMarkup, breadcrumbSchema, productTrail } from "../cubis-product-breadcrumbs.mjs";
import { renderProductPage } from "../../scripts/generate-product-seo-pages.mjs";

const product = { category_id: "3", category_ids: ["4", "3"], category_name: "Denumire veche" };
const categories = [
  { id: 3, name: "Manete accelerație", slug: "manete-acceleratie", parent_id: "2" },
  { id: 1, name: "TROTINETE ELECTRICE", slug: "trotinete-electrice" },
  { id: 4, name: "Alte accesorii", slug: "alte-accesorii" },
  { id: 2, name: "Componente electrice", slug: "componente-electrice", parent_id: 1 },
];

test("the product navigation and JSON-LD follow the same primary category, from root to leaf", () => {
  const trail = productTrail(product, categories);
  assert.deepEqual(trail.map(step => step.name), ["Acasă", "Trotinete electrice", "Componente electrice", "Manete accelerație"]);
  const paths = ["/", "/magazin?category=trotinete-electrice", "/magazin?category=componente-electrice", "/magazin?category=manete-acceleratie"];
  assert.deepEqual(trail.map(step => step.href), paths);
  const schema = breadcrumbSchema(trail, "https://cubisshop.ro");
  assert.equal(schema["@type"], "BreadcrumbList");
  assert.deepEqual(schema.itemListElement, trail.map(({ name }, i) => ({
    "@type": "ListItem", position: i + 1, name, item: "https://cubisshop.ro" + paths[i],
  })));
});

test("the leaf omits an exact repeated parent without renaming the category or changing its link", () => {
  const rows = [
    { id: 1, name: "Insta360", slug: "insta360" },
    { id: 2, name: "Insta360 X5", slug: "insta360-x5", parent_id: 1 },
  ];
  const trail = productTrail({ category_id: 2 }, rows);
  assert.match(breadcrumbMarkup(trail, String), /Insta360<\/a> <a href="\/magazin\?category=insta360-x5" aria-label="Insta360 X5">X5<\/a>$/);
  assert.equal(breadcrumbSchema(trail, "https://cubisshop.ro").itemListElement.at(-1).name, "Insta360 X5");
  const partial = productTrail({ category_id: 2 }, [rows[0], { ...rows[1], name: "Insta360Pro" }]);
  assert.match(breadcrumbMarkup(partial, String), />Insta360Pro<\/a>$/);
});

test("slug-only product, changing parents, missing parents and cycles remain navigable", () => {
  const moved = categories.map(row => row.id === 3 ? { ...row, parent_id: 4 } : row);
  assert.deepEqual(productTrail({ category_slug: "manete-acceleratie" }, moved).map(step => step.name),
    ["Acasă", "Alte accesorii", "Manete accelerație"]);
  const cycle = categories.map(row => row.id === 1 ? { ...row, parent_id: 3 } : row);
  assert.deepEqual(productTrail(product, cycle), productTrail(product, categories));
  assert.equal(productTrail(product, [categories[0]]).length, 2);
  assert.equal(productTrail(product, null)[1].href, "/magazin?category=3");
  assert.equal(productTrail({}, categories)[1].href, "/magazin");
  assert.equal(productTrail(product, [{ ...categories[0], is_active: false }])[1].href, "/magazin");
});

test("special characters are escaped and demo flags stay out of structured data", () => {
  const trail = productTrail(product, [{ id: 3, name: "Audio & video", slug: "a&b" }]);
  const markup = breadcrumbMarkup(trail, value => value.replaceAll("&", "&amp;"), path => path + (path.includes("?") ? "&" : "?") + "demo=1");
  assert.match(markup, /href="\/magazin\?category=a%26b&amp;demo=1">Audio &amp; video<\/a>/);
  assert.equal(breadcrumbSchema(trail, "https://cubisshop.ro").itemListElement[1].item, "https://cubisshop.ro/magazin?category=a%26b");
});

test("the SEO generator writes the same navigation and exactly one breadcrumb schema before rendering JS", async () => {
  const template = await readFile(new URL("../produs.html", import.meta.url), "utf8");
  const html = renderProductPage(template, {
    ...product, slug: "maneta-test", name: "Manetă test", price: 80, images: [{ url: "/assets/cubis-shop-icon.png" }],
  }, [], categories);
  const trail = productTrail(product, categories);
  const nav = html.match(/<nav[^>]*data-product-breadcrumb[^>]*>(.*?)<\/nav>/s);
  assert.equal(nav[1], breadcrumbMarkup(trail, value => value));
  const scripts = [...html.matchAll(/<script type="application\/ld\+json" data-gt-breadcrumb-schema>(.*?)<\/script>/gs)];
  assert.equal(scripts.length, 1);
  assert.deepEqual(JSON.parse(scripts[0][1]), breadcrumbSchema(trail, process.env.CUBIS_WEBSITE_URL || "https://cubisshop.ro"));
});
