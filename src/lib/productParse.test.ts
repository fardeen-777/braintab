import { describe, expect, it } from 'vitest';
import { findPrice, findSizes, findStore, findProductType, guessTitle, isGenericTitle, parseProduct } from './productParse';

const sample = `Oversized Drop Shoulder Tee
Premium cotton, relaxed fit, unisex

Size: SM L XL XXL

Tk 850 Tk 1,200

Sold by: Urban Threads BD`;

describe('parseProduct', () => {
  it('reads the OCR sample', () => {
    const p = parseProduct(sample);
    expect(p.price).toBe(850);
    expect(p.sizes).toEqual(['S', 'M', 'L', 'XL', 'XXL']);
    expect(p.store).toBe('Urban Threads BD');
    expect(p.productType).toBe('Drop shoulder tee');
    expect(p.titleGuess).toBe('Oversized Drop Shoulder Tee');
  });
});
describe('findPrice', () => {
  it('handles formats', () => {
    expect(findPrice('৳ 1,299')).toBe(1299);
    expect(findPrice('Price: 450 Tk')).toBe(450);
    expect(findPrice('$24.99')).toBe(24.99);
    expect(findPrice('BDT 2,500 BDT 1,999')).toBe(1999);
    expect(findPrice('no price here, 5 items')).toBeNull();
  });
});
describe('findSizes', () => {
  it('reads a bare size line', () => expect(findSizes('Colors\nS M L XL')).toEqual(['S', 'M', 'L', 'XL']));
  it('ignores stray letters', () => expect(findSizes('Made in L.A. with love\nM')).toEqual([]));
  it('numeric shoe sizes after the label', () => expect(findSizes('Size: 40 41 42')).toEqual(['40', '41', '42']));
});
describe('misc', () => {
  it('store from known names', () => expect(findStore('daraz.com.bd flash sale')).toBe('Daraz'));
  it('product type', () => expect(findProductType('Mens running shoes')).toBe('Shoes'));
  it('title guess skips labels', () => expect(guessTitle('Size: M\nTk 500\nSlim Fit Cotton Polo Shirt')).toBe('Slim Fit Cotton Polo Shirt'));
  it('generic titles', () => { expect(isGenericTitle('Screenshot_2026-12-20.png')).toBe(true); expect(isGenericTitle('Cool tee')).toBe(false); });
});
