/** Run: npx tsx src/components/overview/inventoryCsv.test.ts */
import assert from 'node:assert/strict';
import { INVENTORY_TEMPLATE, parseInventoryCsv } from './inventoryCsv';

assert.deepEqual(parseInventoryCsv(INVENTORY_TEMPLATE).errors, ['This file has no vehicles.']);

const ok = parseInventoryCsv('VIN,Year,Make,Model,Days on lot,Spiff Bonus\nabc123,2025,Kia,K5,40,"$1,200"\n\n');
assert.deepEqual(ok.errors, []);
assert.deepEqual(ok.units[0], {
  vin: 'abc123', year: 2025, make: 'Kia', model: 'K5', trim: null, days_on_lot: 40, spiff_bonus: 1200, status: 'available',
});

assert.deepEqual(parseInventoryCsv('vin,year\nx,1').errors, ['Missing columns: make, model, days_on_lot']);
assert.deepEqual(parseInventoryCsv('vin,year,make,model,days_on_lot\nabc123,2025,Kia,K5,').errors, [
  'Row 2: check days_on_lot',
]);
console.log('inventoryCsv ok');
