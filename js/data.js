/* Demo seed data. Real deployment: replace with a backend + database.
   A service = name, unit, optional add-ons, and a list of options (variants) with prices.
   Options may share a "group" (e.g. color mode or sticker material). */
const STATUS = ['Pending', 'Printing', 'Ready for pickup', 'Completed', 'Cancelled'];
const doc = m => Object.entries(m).flatMap(([group, [a, b, c]]) => [['Letter/Short', a], ['A4', b], ['Legal/Long', c]].map(([label, price]) => ({group, label, price})));
const opts = (...a) => a.map(([label, price]) => ({group: '', label, price}));
const SEED = {
  services: [
    {id:1,name:'Docs printing: text only',icon:'doc',unit:'page',askCopies:true,groupLabel:'Color',eta:'Same day',active:true,needsFile:true,desc:'Documents with text only. Priced per page.',addons:[],
      variants:doc({'Black & white':[2,3,4],'Partially colored':[3,4,4],'Full colored':[4,5,6]})},
    {id:2,name:'Docs printing: text with image',icon:'book',unit:'page',askCopies:true,groupLabel:'Color',eta:'Same day',active:true,needsFile:true,desc:'Documents that mix text and pictures. Priced per page.',addons:[],
      variants:doc({'Black & white':[4,5,6],'Partially colored':[6,6,7],'Full colored':[10,11,12]})},
    {id:3,name:'Docs printing: image only',icon:'photo',unit:'page',askCopies:true,groupLabel:'Color',eta:'Same day',active:true,needsFile:true,desc:'Full-page images. Priced per page.',addons:[],
      variants:doc({'Black & white':[10,11,12],'Full colored':[14,15,16]})},
    {id:4,name:'ID picture package',icon:'card',unit:'set',askCopies:false,groupLabel:'Type',eta:'Same day',active:true,needsFile:true,desc:'Choose a package and upload your photo.',addons:[],
      variants:opts(['Set A · 1×1 (8 pcs) + 2×2 (2 pcs)',60],['Set B · 1×1 (4 pcs) + 2×2 (3 pcs)',60],['Set C · 1×1 (8 pcs) + 2×2 (6 pcs)',90],['Set D · 2×2 (8 pcs)',70],['Set E · Passport size (5 pcs)',50],['Set F · 1×1 (4 pcs) + 2×2 (3 pcs) + Passport size (5 pcs)',100])},
    {id:5,name:'Polaroid printing',icon:'frame',unit:'set',askCopies:false,groupLabel:'Material',subLabel:'Size',eta:'1 day',active:true,needsFile:true,desc:'Polaroid prints sold in sets. Choose a material, a size and a set. Mini prices are from the shop pricelist; other sizes are samples: edit them in Admin.',addons:[],
      variants:(() => { const sz = {'Mini (2.1×3.4 in)':[30,50,100],'Classic (3.5×4.2 in)':[40,65,130],'Wide (3.4×4.3 in)':[50,85,165]}; return ['Glossy','Matte'].flatMap(group => Object.entries(sz).flatMap(([sub, pr]) => ['5 pcs','10 pcs','15 pcs'].map((label, k) => ({group, sub, label, price: pr[k]})))); })()},
    {id:6,name:'Customized stickers',icon:'star',unit:'sticker',askCopies:false,groupLabel:'Material',eta:'2 days',active:true,needsFile:true,desc:'Stickers made from your design.',addons:[{label:'Die-cut shape',price:2}],
      variants:[['Glossy','2×2 in',5],['Glossy','3×3 in',8],['Glossy','A4 sheet',35],['Matte','2×2 in',5],['Matte','3×3 in',8],['Matte','A4 sheet',35],['Waterproof vinyl','2×2 in',8],['Waterproof vinyl','3×3 in',12],['Waterproof vinyl','A4 sheet',50]].map(([group,label,price]) => ({group,label,price}))}
  ],
  users: [
    {id:1,name:'Admin Owner',email:'admin@printique.ph',phone:'0917 000 0000',pw:'admin123',role:'admin'},
    {id:2,name:'Maria Santos',email:'demo@gmail.com',phone:'0918 123 4567',pw:'demo123',role:'customer'},
  ],
  orders: [
    {id:'PQ-1001',uid:2,sid:1,files:['thesis-draft.pdf'],group:'Black & white',opt:'A4',item:'Black & white · A4',addons:[],qty:120,copies:2,notes:'Double-sided if possible',pay:'cop',ref:'',payStatus:'Paid',status:'Completed',total:720,date:'2026-11-20T10:15'},
    {id:'PQ-1002',uid:2,sid:4,files:['my-photo.jpg'],group:'',opt:'Set A · 1×1 (8 pcs) + 2×2 (2 pcs)',item:'Set A · 1×1 (8 pcs) + 2×2 (2 pcs)',addons:[],qty:1,copies:1,notes:'',pay:'gcash',ref:'7004512398',payStatus:'Verified',status:'Ready for pickup',total:60,date:'2026-11-25T14:40'},
    {id:'PQ-1003',uid:3,sid:6,files:['logo-sticker.png'],group:'Waterproof vinyl',opt:'3×3 in',item:'Waterproof vinyl · 3×3 in',addons:['Die-cut shape'],qty:30,copies:1,notes:'',pay:'gcash',ref:'7004518842',payStatus:'Awaiting verification',status:'Pending',total:420,date:'2026-11-26T09:05'},
    {id:'PQ-1004',uid:3,sid:1,files:['forms.docx'],group:'Black & white',opt:'Legal/Long',item:'Black & white · Legal/Long',addons:[],qty:10,copies:5,notes:'',pay:'cop',ref:'',payStatus:'Pay at pickup',status:'Printing',total:200,date:'2026-11-27T11:20'}
  ],
  settings: {name:'Printique',address:'Larcon, Bongabon, Nueva Ecija',phone:'0917 000 0000',email:'milchaprinting@gmail.com',facebook:'Printique',fbUrl:'https://www.facebook.com/Printique',editFee:'Ask us for the exact amount before you order.',hours:'Mon–Sat, 8:00 AM – 6:00 PM',gcash:'0917 000 0000'}
};