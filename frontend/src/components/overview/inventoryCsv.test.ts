/** Run: npx tsx src/components/overview/inventoryCsv.test.ts */
import assert from 'node:assert/strict';
import { decodeCsv, INVENTORY_TEMPLATE, parseInventoryCsv } from './inventoryCsv';

assert.match(parseInventoryCsv(INVENTORY_TEMPLATE).error!, /no vehicles/);
assert.equal(parseInventoryCsv('  \n').error, 'This file is empty.');
assert.deepEqual(parseInventoryCsv('vin,year\nx,1').missing, ['make', 'model', 'days_on_lot']);

const ok = parseInventoryCsv('﻿VIN,Year,Make,Model,Days on lot,Spiff Bonus\nabc123,2025,Kia,K5,40,"$1,200"\n\n');
assert.deepEqual(ok.issues, []);
assert.deepEqual(ok.units, [{ vin: 'ABC123', year: 2025, make: 'Kia', model: 'K5', days_on_lot: 40, spiff_bonus: 1200 }]);

const bad = parseInventoryCsv('vin,year,make,model,days_on_lot,status\n\nabc123,2025,Kia,K5,,weird\nabc124,2025,Kia,K5,0x10,sold');
assert.deepEqual(bad.issues.map((i) => i.row), [3, 4]);
assert.equal(bad.issues[0]!.problems[0], 'Days on lot is empty');
assert.equal(bad.issues[0]!.problems.length, 2);
assert.equal(bad.units.length, 0);

const dealer = parseInventoryCsv(
  'Lot report\nVIN #;Model Year;Make;Model;Date In Stock;Color;Inventory Status\n' +
    'aaaaa;2024;Ford;F-150;12/20/2026;Red;In Stock\n' +
    'bbbbb;2024;Ford;Edge;2026-10-01;Red;Sold\n' +
    'ccccc;2024;Ford;Edge;11/30/26;Red;\n' +
    'AAAAA;2024;Ford;F-150;12/25/2026;Red;available\n',
  new Date(2026, 11, 30),
);
assert.deepEqual(dealer.issues, []);
assert.deepEqual(dealer.units.map((u) => [u.vin, u.days_on_lot, u.status]), [
  ['CCCCC', 30, 'available'], ['AAAAA', 5, 'available'], ['BBBBB', 90, 'sold'],
]);
assert.equal(dealer.duplicates, 1);
assert.deepEqual(dealer.ignored, ['Color']);
assert.equal(decodeCsv(new Uint8Array([0x43, 0x69, 0x74, 0x72, 0x6f, 0xeb, 0x6e]).buffer), 'Citroën');
console.log('inventoryCsv ok');
