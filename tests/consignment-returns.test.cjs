const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').replace(/\r\n/g, '\n');
const channel = '寄倉測試通路';
const sku = 'SKU-A';
const itemKey = 'sku:sku-a';

function source(name) {
  const start = html.indexOf(`    function ${name}(`);
  assert.notEqual(start, -1, name);
  return html.slice(start, html.indexOf('\n    }', start) + 6);
}

function setup() {
  const alerts = [];
  const preview = new Map();
  const catalog = [{ sku, name: '測試商品' }, { sku: 'SKU-B', name: '第二商品' }];
  const salesOrders = [{ orderNo: 'ORDER', channelName: channel }];
  function receipt(returnNo, qty, extra = {}) {
    return { returnNo, channelName: channel, received: true, inboundAt: '2026-12-04',
      items: [{ sku, actualQty: qty }], ...extra };
  }
  const demoSettlementReturns = [
    receipt('SALES', 90),
    receipt('EXCESS', 20, { remark: '月結核對：過允退', items: [
      { sku, actualQty: 20 }, { sku: 'SKU-B', actualQty: 1 },
    ] }),
    receipt('INSPECTION', 10, { orderNo: 'ORDER', remark: '過允退' }),
    receipt('NOT-RECEIVED', 10, { remark: '過允退', received: false, inboundAt: '' }),
    receipt('OTHER-CHANNEL', 10, { remark: '過允退', channelName: '其他通路' }),
  ];
  const context = vm.createContext({
    salesOrders, demoSettlementReturns, settlementRecords: [], financeRecords: [], rows: [],
    financeComposer: { unitPrices: new Map(), selection: new Map(), grossAmounts: new Map() },
    channelBillWizard: { flow: '寄倉', channel, settleYear: 2026, settleMonth: 12, on: true },
    channelBillGroupRemarks: {}, channelBillExportDecl: null, settleDetailMode: 'edit',
    consignInventory: {}, consignBillStock: {}, consignDemoPriceStock: [],
    consignOpeningStock: { [channel]: { 'sku-a': 150 } }, currentRole: '測試',
    CHANNEL_SUPPLY_TAX_RATE: 0.05, SETTLE_TAX_RATE: 0.05, SETTLE_REMARK_MAX: 20, DEMO_STORE_KEY: 'demo',
    console, structuredClone, localStorage: { setItem: (key, data) => preview.set(key, JSON.parse(data)) },
    alert: (message) => alerts.push(message), nowStamp: () => '2026-12-10 12:00:00',
    normalizeSku: (value) => value.trim(), escapeHtml: (value) => String(value ?? ''),
    channelAcceptFlow: () => '寄倉', consignCatalog: () => catalog,
    channelProductPriceOf: () => ({ untaxed: 100, taxed: 105 }),
    channelSupplyRowOf: () => ({ quote: 105 }), channelSupplyQuoteAmount: (item) => item.quote,
    document: { getElementById: (id) => id === 'channelBillSourceConfirm' ? null : {} },
    isOverseasChannel: () => false, channelCurrency: () => 'TWD',
    currencyMoneyText: String, pdfMoney: (n, digits) => Number(n).toFixed(digits),
    renderChannelBillPreview() {}, renderChannelBillDraft() {}, leaveChannelBillWizard() {},
    normalizeSettlementRecord: (record) => record, nextSettlementNo: () => 'BILL',
    channelInvoiceMethod: () => 'finance', isMonthlySettleChannel: () => true,
    persistDemoData: () => true, isFinanceRole: () => true,
    closeSettleRejectModal() {}, invalidateFinanceReview() {}, collectFinanceGroups: () => [], renderFinancePicker() {},
  });
  const functions = [
    'buildChannelBillReturnRows', 'returnSettlementRemaining', 'consignSkuKey', 'consignPriceKey',
    'consignStockKey', 'consignSavedPriceStock', 'consignPriceBalances', 'consignBalance',
    'consignBillStockEntry', 'consignStockCorrections', 'consignHeldQty', 'consignSettlementLimit',
    'consignProductRow', 'prepareConsignImport', 'recordsFromHeaderMatrix', 'consignImportLimitError',
    'commitConsignImport', 'consignReturnMatchRows', 'channelBillCheckedSelection', 'checkedConsignSelection',
    'isChannelBillCreating', 'channelBillHasReturnKindFilter', 'channelBillReturnMatchesFilter',
    'channelBillVisibleReturnRows', 'channelBillRowsWithPins', 'consignReturnRowHtml',
    'settleSelectedRows', 'confirmChannelBillPreview', 'cloneChannelBillPreviewRow',
    'persistChannelBillPreview', 'invalidateChannelBillPreview', 'syncChannelBillActionButtons',
    'settlementSignedQty', 'channelBillQuantityTotals', 'channelBillSourceAmounts', 'channelBillSplitSummaryHtml',
    'channelBillConversionHtml', 'channelBillReturnLink', 'consignPreviewRowHtml', 'detailMoneyText',
    'isNonMonetarySettlementReturn', 'channelBillLineTaxed', 'channelBillUsesUntaxed', 'channelBillPriceParts',
    'channelBillTotals', 'channelBillTotal', 'billTaxTotals', 'calcChannelSupplyQuote', 'documentTaxTotals',
    'moneyCurrency', 'currencyMoneyDigits', 'roundCurrencyMoney', 'roundDetailMoney',
    'settlementAmountSign', 'settlementAmountHtml', 'unitMoneyText', 'channelBillSubmissionAmounts', 'channelBillCurrentRate',
    'channelContractCurrency', 'channelBillContractCurrency', 'channelBillLinesFromRows', 'normalizeSettleRemark', 'channelBillGroupKey',
    'submitChannelBill', 'saveChannelBillRecord', 'holdBillQty', 'restoreSettlementPackageQty',
    'financeLineAmounts', 'financeAllocations', 'financeComposerTotal', 'settleLineTaxFields', 'accRoundMoney',
    'rejectFinanceSources', 'financeSourceLine', 'refreshFinanceSourceStatuses',
  ];
  const headers = html.match(/const consignImportHeaders = \{[^}]+\};/)[0];
  vm.runInContext(headers + '\n' + functions.map(source).join('\n') + `
    let settleRows = buildChannelBillReturnRows(channelBillWizard.channel);
    let channelBillPreviewSnapshot = [];
    let channelBillPreviewReady = false;
    let channelBillAppliedReturnFilter = null;
    const channelBillPinnedOrder = new Set();
    const channelProfiles = { [channelBillWizard.channel]: { currency: "TWD" } };
  `, context);
  const run = (code) => vm.runInContext(code, context);
  function select(returnNo, qty) {
    const row = run('settleRows').find((line) => line.returnNo === returnNo && line.sku === sku);
    Object.assign(row, { checked: true, settleQty: qty });
    context.invalidateChannelBillPreview();
    return row;
  }
  function importStatement() {
    const worksheet = [
      ['SKU', '本月進貨', '本月退貨', '本月銷貨', '本月存貨', '商品報價'],
      [sku, 0, 100, 0, 50, 105],
    ];
    const batch = context.prepareConsignImport(worksheet, channel);
    assert.equal(batch.stock[0].calculated, 50);
    assert.equal(context.commitConsignImport(batch, new Map()), true);
    alerts.length = 0;
  }
  return { context, run, alerts, preview, select, importStatement };
}

test('classifies a return once per receipt and keeps linked, unreceived, and other-channel rules', () => {
  const { context } = setup();
  const rows = context.buildChannelBillReturnRows(channel);
  assert.deepEqual(Array.from(rows, ({ returnNo, returnKind }) => [returnNo, returnKind]), [
    ['SALES', '銷退'], ['EXCESS', '過允退'], ['EXCESS', '過允退'], ['INSPECTION', '驗退'],
  ]);
  assert.match(html, /<option value="過允退">過允退<\/option>/);
});

test('shows the receipt type in the list and filters by it without clearing hidden selections', () => {
  const { context, run, select } = setup();
  const excluded = select('SALES', 1);
  context.channelBillVisibleReturnRows();
  assert.equal(context.channelBillHasReturnKindFilter(), true);
  run('channelBillAppliedReturnFilter = { orders: [], numbers: [], kind: "過允退" }');
  const filtered = context.channelBillVisibleReturnRows();
  assert.deepEqual(Array.from(filtered, (row) => row.returnNo), ['EXCESS', 'EXCESS']);
  for (const row of filtered) assert.match(context.consignReturnRowHtml(row, false), /<td>過允退<\/td>/);
  assert.equal(excluded.checked, true);
  assert.equal(excluded.settleQty, 1);
  run('channelBillAppliedReturnFilter = null');
  assert.equal(context.channelBillVisibleReturnRows()[0], excluded);
});

test('matches 90 sales returns plus 10 excess returns and counts them in the red preview total', () => {
  const { context, run, preview, select, importStatement } = setup();
  importStatement();
  const sales = select('SALES', 90);
  const excess = select('EXCESS', 10);
  select('INSPECTION', 10);
  context.confirmChannelBillPreview();
  assert.equal(run('channelBillPreviewReady'), true);
  const saved = preview.get('demo:bill-preview');
  assert.equal(saved.rows.length, 3);
  assert.equal(context.channelBillQuantityTotals(saved.rows).returned, 100);
  assert.match(context.channelBillSplitSummaryHtml(saved.rows), /bill-quantity-return">退貨\/100</);
  assert.match(context.consignPreviewRowHtml(excess), /過允退.*<td class="num">-10<\/td>/s);
  assert.equal(saved.returnAmount, -9450);
  assert.equal(saved.returnAmount, context.channelBillSourceAmounts([sales]).returnAmount);
});

test('inspection returns cannot fill a statement shortage, and no statement means no reconciliation', () => {
  const { context, run, alerts, select, importStatement } = setup();
  select('SALES', 90);
  select('INSPECTION', 10);
  assert.equal(context.consignReturnMatchRows(run('settleRows'), {}).length, 0);
  importStatement();
  context.confirmChannelBillPreview();
  assert.equal(run('channelBillPreviewReady'), false);
  assert.deepEqual(alerts, ['SKU-A 的應退貨數量（100）與已選退貨數量（90）不相等']);
});

test('submission holds excess units, finance reversal releases them, and inventory stays at the imported balance', () => {
  const { context, alerts, select, importStatement } = setup();
  importStatement();
  const sales = select('SALES', 90);
  const excess = select('EXCESS', 10);
  context.confirmChannelBillPreview();
  assert.equal(context.returnSettlementRemaining(excess.returnNo, itemKey, 20), 20);
  context.submitChannelBill();
  assert.match(alerts.at(-1), /已成功送出/);
  const bill = context.settlementRecords[0];
  assert.equal(bill.status, '待結算');
  assert.equal(bill.qtyHeld, true);
  assert.equal(context.returnSettlementRemaining(excess.returnNo, itemKey, 20), 10);
  assert.equal(context.consignBalance(channel, sku), 50);
  const line = bill.lines[1];
  assert.equal(line.returnKind, '過允退');
  assert.equal(line.amount, 0);
  assert.equal(bill.total, context.channelBillTotal([sales]));
  assert.equal(bill.settlementAmountTwd, context.channelBillSubmissionAmounts([sales], true).amountTwd);

  const financeItem = { id: 'excess', line, sources: [{ line, bill, used: 0, available: 10, index: 1 }] };
  context.financeComposer.unitPrices.set('excess', 100);
  const [allocation] = context.financeAllocations(financeItem, 10, -1000);
  assert.equal(allocation.financeQty, -10);
  assert.equal(allocation.financeSourceTotal, 0);
  const salesLine = bill.lines[0];
  const [salesAllocation] = context.financeAllocations({
    id: 'sales', line: salesLine, sources: [{ line: salesLine, bill, used: 0, available: 90, index: 0 }],
  }, 90);
  assert.equal(context.financeComposerTotal([salesAllocation, allocation], []), -9450);
  assert.equal(context.financeLineAmounts(bill, { ...line, financeTaxed: -1000 }).taxed, 0);
  context.financeSelectedLines = () => [allocation];
  context.rejectFinanceSources('退貨數量待核對');
  assert.equal(context.returnSettlementRemaining(excess.returnNo, itemKey, 20), 20);
  assert.equal(context.returnSettlementRemaining(sales.returnNo, itemKey, 90), 0);
  assert.equal(context.consignBalance(channel, sku), 50);
});
