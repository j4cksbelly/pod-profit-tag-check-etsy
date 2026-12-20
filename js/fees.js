/**
 * Default US Etsy fee table for POD Profit & Tag Check for Etsy.
 * Sources checked Dec 20, 2026:
 * - Etsy Fees & Payments Policy (page dated Oct 5, 2026)
 * - Etsy Help: Offsite Ads, fee basics
 *
 * US notes used by v1:
 * - Transaction fee: 6.5% of displayed item price + shipping (not sales tax)
 * - Payment processing: 3% + $0.25 of the sale total (tax would be included
 *   in a real order; v1 does not take a sales-tax input)
 * - Listing fee: $0.20, allocated to the sale in this calculator
 * - Offsite Ads: 15% under $10k / 12% at $10k+, capped at $100 per order
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PodFees = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_FEES = {
    listingFee: 0.2,
    transactionRate: 0.065,
    processingRate: 0.03,
    processingFixed: 0.25,
    offsiteAdsRateStandard: 0.15,
    offsiteAdsRateHighVolume: 0.12,
    offsiteAdsCap: 100,
    lastChecked: '2026-12-20',
    notes:
      'US Etsy Payments defaults. Transaction and Offsite Ads fees exclude US sales tax. Processing is assessed on the sale total.',
  };

  var DEFAULT_FLOORS = {
    normalNet: 5,
    offsiteNet: 0,
  };

  function cloneFees(fees) {
    var src = fees || DEFAULT_FEES;
    return {
      listingFee: Number(src.listingFee),
      transactionRate: Number(src.transactionRate),
      processingRate: Number(src.processingRate),
      processingFixed: Number(src.processingFixed),
      offsiteAdsRateStandard: Number(src.offsiteAdsRateStandard),
      offsiteAdsRateHighVolume: Number(src.offsiteAdsRateHighVolume),
      offsiteAdsCap: Number(src.offsiteAdsCap),
      lastChecked: src.lastChecked || DEFAULT_FEES.lastChecked,
      notes: src.notes || DEFAULT_FEES.notes,
    };
  }

  function cloneFloors(floors) {
    var src = floors || DEFAULT_FLOORS;
    return {
      normalNet: Number(src.normalNet),
      offsiteNet: Number(src.offsiteNet),
    };
  }

  return {
    DEFAULT_FEES: DEFAULT_FEES,
    DEFAULT_FLOORS: DEFAULT_FLOORS,
    cloneFees: cloneFees,
    cloneFloors: cloneFloors,
  };
});
