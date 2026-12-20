/**
 * Etsy POD profit engine: landed cost, itemized fees, Offsite Ads, floors,
 * minimum-price solver, and target-net solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./fees.js'));
  } else {
    root.PodCalculator = factory(root.PodFees);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PodFees) {
  'use strict';

  function toCents(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    return Math.round(n * 100);
  }

  function fromCents(cents) {
    return Math.round(cents) / 100;
  }

  function pctCents(amountCents, rate) {
    return Math.round(amountCents * Number(rate));
  }

  function money(value) {
    return fromCents(toCents(value));
  }

  function clampDiscount(percent) {
    var n = Number(percent);
    if (!isFinite(n) || n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function offsiteRateFor(fees, shopTier) {
    if (shopTier === 'high' || shopTier === 0.12 || shopTier === '12') {
      return fees.offsiteAdsRateHighVolume;
    }
    return fees.offsiteAdsRateStandard;
  }

  function normalizeInput(raw) {
    var input = raw || {};
    return {
      itemPrice: money(input.itemPrice),
      shippingCharged: money(input.shippingCharged),
      discountPercent: clampDiscount(input.discountPercent),
      productionCost: money(input.productionCost),
      supplierShipping: money(input.supplierShipping),
      otherCosts: money(input.otherCosts),
      shopTier: input.shopTier === 'high' ? 'high' : 'standard',
      fees: PodFees.cloneFees(input.fees),
      floors: PodFees.cloneFloors(input.floors),
    };
  }

  function landedCostCents(input) {
    return (
      toCents(input.productionCost) +
      toCents(input.supplierShipping) +
      toCents(input.otherCosts)
    );
  }

  function calculate(raw) {
    var input = normalizeInput(raw);
    var fees = input.fees;
    var itemCents = toCents(input.itemPrice);
    var shippingCents = toCents(input.shippingCharged);
    var discountRate = input.discountPercent / 100;
    var discountedItemCents = Math.round(itemCents * (1 - discountRate));
    var orderCents = discountedItemCents + shippingCents;
    var landedCents = landedCostCents(input);

    var listingCents = toCents(fees.listingFee);
    var transactionCents = pctCents(orderCents, fees.transactionRate);
    var processingCents =
      pctCents(orderCents, fees.processingRate) + toCents(fees.processingFixed);

    var adsRate = offsiteRateFor(fees, input.shopTier);
    var uncappedAdsCents = pctCents(orderCents, adsRate);
    var capCents = toCents(fees.offsiteAdsCap);
    var adsCents = Math.min(uncappedAdsCents, capCents);
    var adsCapped = uncappedAdsCents > capCents;

    var normalFeesCents = listingCents + transactionCents + processingCents;
    var offsiteFeesCents = normalFeesCents + adsCents;
    var revenueCents = orderCents;
    var normalNetCents = revenueCents - normalFeesCents - landedCents;
    var offsiteNetCents = revenueCents - offsiteFeesCents - landedCents;

    var floors = input.floors;
    var normalPass = fromCents(normalNetCents) + 1e-9 >= floors.normalNet;
    var offsitePass = fromCents(offsiteNetCents) + 1e-9 >= floors.offsiteNet;

    return {
      input: input,
      discountedItemPrice: fromCents(discountedItemCents),
      orderTotal: fromCents(orderCents),
      landedCost: fromCents(landedCents),
      fees: {
        listing: fromCents(listingCents),
        transaction: fromCents(transactionCents),
        processing: fromCents(processingCents),
        offsiteAds: fromCents(adsCents),
        offsiteAdsUncapped: fromCents(uncappedAdsCents),
        offsiteAdsRate: adsRate,
        offsiteAdsCapped: adsCapped,
        normalTotal: fromCents(normalFeesCents),
        offsiteTotal: fromCents(offsiteFeesCents),
      },
      normalNet: fromCents(normalNetCents),
      offsiteNet: fromCents(offsiteNetCents),
      normalMargin: orderCents ? normalNetCents / orderCents : 0,
      offsiteMargin: orderCents ? offsiteNetCents / orderCents : 0,
      floors: {
        normalNet: floors.normalNet,
        offsiteNet: floors.offsiteNet,
        normalPass: normalPass,
        offsitePass: offsitePass,
        bothPass: normalPass && offsitePass,
      },
    };
  }

  function withPrice(raw, price) {
    var next = {};
    var key;
    for (key in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, key)) next[key] = raw[key];
    }
    next.itemPrice = price;
    return next;
  }

  function passesBoth(raw, price) {
    return calculate(withPrice(raw, price)).floors.bothPass;
  }

  function minPriceForFloors(raw) {
    var input = normalizeInput(raw);
    if (input.discountPercent >= 100) {
      var zero = calculate(withPrice(input, 0));
      return {
        possible: zero.floors.bothPass,
        price: zero.floors.bothPass ? 0 : null,
        result: zero.floors.bothPass ? zero : null,
        reason: zero.floors.bothPass
          ? 'A 100% discount leaves only buyer shipping as revenue.'
          : 'A 100% discount cannot meet the floors from shipping alone.',
      };
    }

    var lo = 0;
    var hi = 1;
    var hiResult = calculate(withPrice(input, fromCents(hi)));
    var guard = 0;
    while (!hiResult.floors.bothPass && hi < 100000000 && guard < 40) {
      hi *= 2;
      hiResult = calculate(withPrice(input, fromCents(hi)));
      guard += 1;
    }
    if (!hiResult.floors.bothPass) {
      return {
        possible: false,
        price: null,
        result: null,
        reason: 'No item price in range meets both profit floors.',
      };
    }

    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (passesBoth(input, fromCents(mid))) hi = mid;
      else lo = mid + 1;
    }

    var price = fromCents(lo);
    return {
      possible: true,
      price: price,
      result: calculate(withPrice(input, price)),
      reason: null,
    };
  }

  function minPriceForTargetNet(raw, targetNet, saleType) {
    var input = normalizeInput(raw);
    var target = Number(targetNet);
    if (!isFinite(target)) target = 0;
    var field = saleType === 'offsite' ? 'offsiteNet' : 'normalNet';

    function meets(price) {
      return calculate(withPrice(input, price))[field] + 1e-9 >= target;
    }

    if (input.discountPercent >= 100) {
      var zero = calculate(withPrice(input, 0));
      return {
        possible: meets(0),
        price: meets(0) ? 0 : null,
        result: meets(0) ? zero : null,
      };
    }

    var lo = 0;
    var hi = 1;
    var guard = 0;
    while (!meets(fromCents(hi)) && hi < 100000000 && guard < 40) {
      hi *= 2;
      guard += 1;
    }
    if (!meets(fromCents(hi))) {
      return { possible: false, price: null, result: null };
    }
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (meets(fromCents(mid))) hi = mid;
      else lo = mid + 1;
    }
    var price = fromCents(lo);
    return {
      possible: true,
      price: price,
      result: calculate(withPrice(input, price)),
    };
  }

  function saleScenarios(raw, discounts) {
    var list = discounts && discounts.length ? discounts : [0, 10, 15, 20, 25, 30];
    return list.map(function (discount) {
      var next = {};
      var key;
      for (key in raw) {
        if (Object.prototype.hasOwnProperty.call(raw, key)) next[key] = raw[key];
      }
      next.discountPercent = discount;
      var result = calculate(next);
      return {
        discountPercent: clampDiscount(discount),
        result: result,
      };
    });
  }

  return {
    toCents: toCents,
    fromCents: fromCents,
    money: money,
    calculate: calculate,
    minPriceForFloors: minPriceForFloors,
    minPriceForTargetNet: minPriceForTargetNet,
    saleScenarios: saleScenarios,
    normalizeInput: normalizeInput,
  };
});
