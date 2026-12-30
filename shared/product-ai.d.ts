export interface Reference { id:string; name:string }
export type ImportProduct = {
  fields:{name:string; price:string; sku:string; ean:string; short_description:string; description_html:string; meta_title:string; meta_description:string; stock_quantity:string; discount_type:'percent'|'fixed'; discount_value:string; is_active:false; manufacturer_id:string|null; category_ids:string[]; category_id:string|null; brand_ids:string[]};
  images:{alt_text:string;key:string}[];
  variants:{attribute:string;value:string;sku:string;price:string;color:string;image_ids:string[]}[];
  questions:{question:string;answer:string}[];
  specifications:{group:string;label:string;value:string}[];
  notices:string[];
}
export const prompt:string;
export function parseProduct(text:string,refs?:{categories:Reference[];brands:Reference[];manufacturers:Reference[]}):ImportProduct;
export function overview(p:ImportProduct):string;
