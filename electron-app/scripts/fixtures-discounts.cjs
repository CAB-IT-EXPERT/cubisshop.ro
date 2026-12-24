// Synthetic catalog and orders for the isolated CRM tests.
module.exports = () => {
  const names = [
    ['Bun venit în Cubis Shop', 'BUNVENIT10'], ['Accesorii pentru camere', 'FOTO25'],
    ['Piese de trotinetă', 'URBAN15'], ['Clienți fideli', 'FIDEL20'],
    ['Rechizite pentru birou', 'BIROU30'], ['Curele de ceas', 'CEAS15'],
    ['Pachete pentru vacanță', 'VACANTA'], ['Accesorii de gaming', 'JOCURI'],
    ['Încărcătoare rapide', 'RAPID'], ['Weekend de reduceri', 'WEEKEND'],
  ];
  const products = ['Set de acumulatori și încărcător dublu', 'Încărcător USB-C', 'Cameră de acțiune', 'Acumulator foto'].map((name,i) => ({
    id: 'p' + i, name, sku: 'CS-' + (1657+i), images: [], stock_mode: 'fixed', stock_quantity: 18-i,
  }));
  const customers = ['Maria Oprea', 'Andrei Ilie', 'Ioana Stan', 'Radu Damian'].map((full_name,i) => ({
    id: 'c' + i, full_name, email: 'client'+i+'@example.com', is_active: true,
  }));
  const items = Array.from({length: 23}, (_,i) => {
    const [title,code] = names[i%10];
    const suffix = i<10 ? '' : ' ' + (i+1);
    const group = i%5;
    const product_ids = group === 1 ? ['p0','p2'] : [];
    const amount = [10,25,15,20,30][group];
    const count = [3,0,9,0,4][group];
    return {
      id: 'd'+i, title: title+suffix, code: code+suffix.trim(), description: i===0 ? 'Un cadou la prima comandă pentru clienții cu cont.' : '',
      discount_type: [1,4].includes(group) ? 'fixed':'percent', discount_value: amount,
      min_order_value: i%2===0 ? 150 : null, audience: ['registered','all','all','selected','all'][group],
      scope: product_ids.length ? 'product':'global', product_id: product_ids[0] || null, product_ids,
      customer_ids: group===3 ? ['c2']:[], customer_count: group===3 ? 1:0, application_count: count,
      total_discount_given: i===0 ? 78.5 : amount*count, average_discount: count ? amount:0, product_name: null, product_slug: null,
      usage_mode: i%2===0 ? 'once_per_customer':'unlimited', auto_apply: group!==2, show_banner: group===0,
      banner_text: i===0 ? 'Ai 10% reducere la prima comandă de peste 150 lei.' : '',
      valid_from: group===1 ? '2099-01-01 09:00:00':null,
      valid_until: group===4 ? '2024-06-30 20:00:00':null, is_active: group!==3,
    };
  });
  const applications = customers.map((customer,i) => ({
    id:'o'+i,order_number:'CS-20261018-100'+i, status:i===3?'cancelled':'completed',
    customer_display_name:customer.full_name,customer_name:customer.full_name,customer_email:customer.email,
    subtotal:[250,185,350,400][i], discount_total:[25,18.5,35,40][i], total:[225,166.5,315,360][i],
    created_at:'2026-10-18 1'+(5-i)+':22:00', is_counted:i!==3,
  }));
  const summary = {all_application_count:4,application_count:3,total_discount_given:78.5,average_discount:26.17,orders_total:706.5};
  return {items,applications,summary,products,customers};
};
