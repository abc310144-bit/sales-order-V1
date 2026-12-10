const {test}=require('node:test');const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replace(/\r\n/g,'\n');
function source(n){const a=html.search(new RegExp('    (?:async )?function '+n+'\\('));assert(a>=0,n);return html.slice(a,html.indexOf('\n    }',a)+6);}
function setup(){const els={},alerts=[];const c=vm.createContext({Number,String,Math,Date,Array,Set,console,
 channelProfiles:{USD:{currency:'USD',contractCurrency:'USD',monthlySettle:false,invoiceMethod:'system'},TWD:{currency:'TWD',monthlySettle:true,invoiceMethod:'finance'}},
 channelContractCurrency:n=>n==='USD'?'USD':'TWD',channelCurrency:n=>n==='USD'?'USD':'TWD',isOverseasChannel:n=>n==='USD',
 exportDeclReady:f=>!!f?.data,settleBillTaxedTotal:()=>99999,STAMP_MAX_BYTES:2097152,SETTLE_TAX_RATE:0.05,
 document:{getElementById:id=>els[id]||(els[id]={value:id==='monthlyBillPageSize'?'10':'',textContent:'',innerHTML:'',disabled:false,title:'',classList:{toggle(){},add(){},remove(){}}})},
 pdfMoney:(n,d)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),
 escapeHtml:x=>String(x??''),formatBillSettlePeriod:()=> '2026年11月',statusTag:x=>x,
 isFinanceRole:()=>true,alert:x=>alerts.push(x),persistDemoData:()=>{throw Error('must not persist');},
 settlementRecords:[],financeRecords:[],financeComposer:{draft:null},monthlyBillViewId:'B',currentRole:'財務',financeWorkingLines:[],monthlyBillPage:1,monthlyBillResults:[],
 isMonthlySettleChannel:()=>false,lineShipInvoice:line=>line.invoiceNo ? {no:line.invoiceNo,date:line.invoiceDate} : null,
 settleLineTaxFields:line=>({untaxed:line.price,taxed:line.priceTaxed,tax:line.tax,amount:line.amount}),
 });
 vm.runInContext(['moneyCurrency','currencyMoneyDigits','roundCurrencyMoney','roundDetailMoney','currencyMoneyText',
  'financeAmountText','settlementAmountSign','settlementAmountHtml','financeSettlementTwd','financeLineAmounts','financeWorkingTotal','financeSettlementAction','financeCanEdit',
  'settlementSignedQty','isNonMonetarySettlementReturn','channelInvoiceMethod','billUsesShipInvoices','billRequiresFinanceInvoice','validateSettlementInvoiceFile',
  'monthlyBillDocument','fillMonthlyBillFilterOptions','getMonthlyBillFiltered','renderMonthlyBillTable','renderMonthlyBillPage',
  'confirmFinanceSettlement','financeBillById','saveFinanceDocument','saveFinanceSettlement'].map(source).join('\n'),c);
 return {c,els,alerts};
}
test('finance reads the saved TWD total and displays an integer without recomputing order prices',()=>{
 const {c}=setup();const b={channelName:'USD',currency:'USD',settlementAmountTwd:23189.92,originalSettlementAmount:721.9,exchangeRate:999};
 assert.equal(c.financeSettlementTwd(b),23190);assert.equal(c.financeAmountText(c.financeSettlementTwd(b)),'23,190');
 assert.equal(c.financeSettlementTwd({channelName:'USD',currency:'USD',total:721.9,exchangeRate:32.123456}),23190);
 assert.equal(c.financeSettlementTwd({channelName:'USD',currency:'USD',total:721.9}),null);
 assert.equal(c.financeSettlementTwd({channelName:'TWD',currency:'TWD',total:1635}),1635);
});
test('list displays the allowance and negative total using saved values',()=>{
 const {c,els}=setup();
 const a={id:'A',channelName:'TWD',priceBasis:'taxed',settlementAmountTwd:100.5,invoiceNo:'INV-A'};
 c.renderMonthlyBillTable([a]);assert.match(els.monthlyBillBody.innerHTML,/<span data-amount-sign="positive">101<\/span>/);
 const b={id:'B',channelName:'USD',priceBasis:'untaxed',settlementAmountTwd:-23189.92,invoiceNo:'INV-B',
  allowance:{no:'CN-9',date:'2026-11-30',amount:-23190}};
 c.renderMonthlyBillTable([b]);assert.match(els.monthlyBillBody.innerHTML,/<span data-amount-sign="negative">-23,190<\/span>/);
 assert.match(els.monthlyBillBody.innerHTML,/<td>折讓單<\/td>\s*<td>CN-9<\/td>\s*<td>2026-11-30<\/td>/);
 assert(!els.monthlyBillBody.innerHTML.includes('INV-B'));
 c.renderMonthlyBillTable([{...b,monthly:true}]);
 assert.match(els.monthlyBillBody.innerHTML,/<td>折讓單<\/td>\s*<td>-<\/td>\s*<td>-<\/td>/);
 assert(!els.monthlyBillBody.innerHTML.includes('CN-9'));
 assert(html.includes('<th class="num">總結算金額</th>'));
});
test('document filter uses the displayed type and the appropriate document date',()=>{
 const {c}=setup();
 const docType=c.document.getElementById('monthlyBillFilterDocumentType');
 const docDate=c.document.getElementById('monthlyBillFilterDocumentDate');
 const base={channelName:'TWD',status:'待結算',settlementAmountTwd:-100};
 c.financeRecords=[
  {...base,id:'pending'},
  {...base,id:'allowance',status:'已結算',allowance:{no:'CN-9',date:'2026-11-30'}},
  {...base,id:'zero',settlementAmountTwd:0},
  {...base,id:'zero-with-ship-invoice',settlementAmountTwd:0,monthly:true,
   lines:[{invoiceNo:'INV-ZERO-SHIP',invoiceDate:'2026-11-30'}]},
  {...base,id:'zero-with-invoice',settlementAmountTwd:0,invoiceNo:'INV-ZERO',invoiceDate:'2026-11-30'},
  {...base,id:'positive-pending',settlementAmountTwd:100,invoiceMethod:'finance'},
  {...base,id:'multiple',monthly:true,lines:[{invoiceNo:'INV-1',invoiceDate:'2026-11-28'},{invoiceNo:'INV-2',invoiceDate:'2026-11-30'}]},
 ];
 docType.value='折讓單';
 assert.deepEqual(Array.from(c.getMonthlyBillFiltered(),rec=>rec.id),['pending','allowance']);
 c.renderMonthlyBillTable(c.getMonthlyBillFiltered());
 assert.match(c.document.getElementById('monthlyBillBody').innerHTML,/<td>折讓單<\/td>\s*<td>-<\/td>\s*<td>-<\/td>/);
 docDate.value='2026-11-30';
 assert.deepEqual(Array.from(c.getMonthlyBillFiltered(),rec=>rec.id),['allowance']);
 docType.value='發票';
 assert.deepEqual(Array.from(c.getMonthlyBillFiltered(),rec=>rec.id),['multiple']);
 docDate.value='';
 assert.deepEqual(Array.from(c.getMonthlyBillFiltered(),rec=>rec.id),['positive-pending','multiple']);
 docType.value='無單據';
 assert.deepEqual(Array.from(c.getMonthlyBillFiltered(),rec=>rec.id),['zero','zero-with-ship-invoice','zero-with-invoice']);
 c.renderMonthlyBillTable(c.getMonthlyBillFiltered());
 assert.match(c.document.getElementById('monthlyBillBody').innerHTML,/<td>無單據<\/td>\s*<td>-<\/td>\s*<td>-<\/td>/);
 docDate.value='2026-11-30';
 assert.equal(c.getMonthlyBillFiltered().length,0);
});
test('nonmonthly invoices appear at bill level and monthly invoices stay at shipment level',()=>{
 const {c,els}=setup();c.billShipInvoices=()=>{throw Error('shipment invoices must not be read');};
 c.isSystemInvoiceChannel=()=>true;
 c.renderMonthlyBillTable([{id:'A',channelName:'USD',settlementAmountTwd:400,invoiceNo:'OWN-1'},
  {id:'B',channelName:'TWD',monthly:true,settlementAmountTwd:400,invoiceNo:'SHIP-1'}]);
 assert.equal((els.monthlyBillBody.innerHTML.match(/OWN-1/g)||[]).length,1);
 assert(!els.monthlyBillBody.innerHTML.includes('SHIP-1'));
});
test('nonmonthly bills use finance invoicing and an existing invoice allows direct confirmation',()=>{
 const {c}=setup();
 const nonmonthly={channelName:'USD',monthly:false,invoiceMethod:'system'};
 const monthly={channelName:'TWD',monthly:true,lines:[{invoiceNo:'SHIP-1'}]};
 assert.equal(c.billRequiresFinanceInvoice(nonmonthly),true);
 assert.equal(c.billRequiresFinanceInvoice(monthly),false);
 assert.equal(c.financeSettlementAction(nonmonthly,100),'invoice');
 assert.equal(c.financeSettlementAction({...nonmonthly,invoiceNo:'INV-1',invoiceDate:'2026-11-30'},100),'confirm');
 assert.equal(c.financeSettlementAction(monthly,100),'confirm');
 assert.equal(c.financeSettlementAction(monthly,-100),'allowance');
});
test('flow uses rounded TWD amount and preserves the direct path for multiple shipment invoices',()=>{
 const {c}=setup();
 const b={id:'B',channelName:'TWD',monthly:false,invoiceMethod:'finance',status:'待結算',settlementAmountTwd:100,lines:[{qty:1}]};
 c.settlementRecords=[b];
 assert.equal(c.financeSettlementAction(b,100),'invoice');
 assert.equal(c.financeSettlementAction(b,-100),'allowance');
 assert.equal(c.financeSettlementAction({...b,monthly:true,lines:[{invoiceNo:'1'},{invoiceNo:'2'}]},-100),'confirm');
 c.confirmFinanceSettlement();
 assert.equal(b.status,'待結算');
 c.financeWorkingLines=[{qty:1,financeQty:3,financeTaxed:-0.40}];
 assert.equal(c.financeWorkingTotal(b),0);
 c.persistDemoData=()=>true;
 c.openMonthlyBillDetail=()=>{};
 c.confirmFinanceSettlement();
 assert.equal(b.status,'已結算');
 assert.equal(b.settlementAmountTwd,0);
 assert.equal(b.lines[0].qty,1);
 assert.equal(b.lines[0].financeQty,3);
});
test('invoice attachments must be PDF or an image and smaller than 2 MB',()=>{
 const {c}=setup();assert.equal(c.validateSettlementInvoiceFile({name:'a.pdf',type:'application/pdf',size:2097151}),'');
 assert(c.validateSettlementInvoiceFile({name:'a.pdf',type:'application/pdf',size:2097152}));
 assert(c.validateSettlementInvoiceFile({name:'a.xlsx',type:'application/octet-stream',size:10}));
});
test('finance quantity edits do not reprice; gross edits derive net and tax with two decimals',()=>{
 const {c}=setup(),line={price:1.1,priceTaxed:1.16,qty:3,financeQty:50};
 const bill={channelName:'USD',currency:'USD',exchangeRate:32.123456};
 const original=JSON.stringify(line),d=c.financeLineAmounts(bill,line);
 assert.equal(d.taxed,111.78);assert.equal(d.untaxed,106.02);assert.equal(d.tax,5.76);
 assert.equal(JSON.stringify(line),original);
 assert.equal(c.financeLineAmounts(bill,{...line,returnNo:'RT1'}).taxed,-111.78);
 const edited=c.financeLineAmounts(bill,{...line,financeTaxed:-100});
 assert.equal(edited.taxed,-100);assert.equal(edited.untaxed,-95.24);assert.equal(edited.tax,-4.76);
 assert.equal(c.financeLineAmounts(bill,{...line,gift:true}).taxed,0);
});
test('buyout uses shipment invoices for nonmonthly channels and finance invoices for monthly channels',()=>{
 const {c}=setup();
 c.channelProfiles.USD.acceptFlow='買斷';
 c.channelProfiles.TWD.acceptFlow='買斷';
 c.isMonthlySettleChannel=name=>c.channelProfiles[name].monthlySettle;
 assert.equal(c.channelInvoiceMethod('USD'),'system');
 assert.equal(c.channelInvoiceMethod('TWD'),'finance');
 assert.equal(c.financeSettlementAction({channelName:'USD'},100),'confirm');
 assert.equal(c.financeSettlementAction({channelName:'TWD'},100),'invoice');
});

test('checked buyout rejection returns are audit rows and the final return unit price and deduction are separate',()=>{
 const {c}=setup();
 c.financeComposer.unitPrices=new Map([['return-item',80]]);
 vm.runInContext(['financeLineQty','financeAllocations','financeComposerTotal'].map(source).join('\n'),c);
 const bill={channelName:'TWD',currency:'TWD'};
 const rejection={returnNo:'RT-1',returnKind:'驗退',qty:2,priceTaxed:100};
 const overWindow={returnNo:'RT-2',returnKind:'過允收退',qty:2,priceTaxed:100,price:95.24};
 const allocate=(line,id)=>c.financeAllocations({
   id,line,sources:[{line,bill,used:0,available:line.qty}],
 },line.qty)[0];
 const excluded=allocate(rejection,'audit-item');
 const repriced=allocate(overWindow,'return-item');
 assert.equal(c.settlementSignedQty(rejection,2),0);
 assert.equal(c.financeLineQty(excluded),0);
 assert.equal(excluded.qty,2);
 assert.equal(excluded.financeSourceTotal,0);
 assert.equal(repriced.financeQty,-2);
 assert.equal(repriced.financeSourceTotal,-160);
 assert.equal(c.financeComposerTotal([{financeSourceTotal:1000},excluded,repriced],[{amount:30}]),810);
});

test('settlement accepts negative totals and totals rounded to zero',()=>{
 const {c}=setup();
 Object.assign(c,{channelBillWizard:{channel:'USD',currency:'USD'},channelBillContractCurrency:()=> 'USD',
 channelBillCurrentRate:()=>32,channelBillTotal:()=>-3.125});
 vm.runInContext(source('channelBillSubmissionAmounts'),c);
 assert.equal(c.channelBillSubmissionAmounts([],true).amountTwd,-100);
 c.channelBillTotal=()=>-0.01;
 assert.equal(c.channelBillSubmissionAmounts([],true).amountTwd,0);
});

