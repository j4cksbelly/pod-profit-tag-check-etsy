/* global PodCalculator, PodTags */
'use strict';

(function () {
  function $(id) {
    return document.getElementById(id);
  }
  function money(n) {
    var value = Number(n);
    if (!isFinite(value)) return '—';
    return (value < 0 ? '-$' : '$') + Math.abs(value).toFixed(2);
  }
  function num(id) {
    return Number($(id).value);
  }
  function input() {
    return {
      itemPrice: num('itemPrice'),
      shippingCharged: num('shippingCharged'),
      discountPercent: num('discountPercent'),
      productionCost: num('productionCost'),
      supplierShipping: num('supplierShipping'),
      otherCosts: num('otherCosts'),
      shopTier: $('shopTier').value,
      floors: { normalNet: num('floorNormal'), offsiteNet: num('floorOffsite') },
    };
  }
  function renderProfit() {
    var data = input();
    var result = PodCalculator.calculate(data);
    var minPrice = PodCalculator.minPriceForFloors(data);
    var target = PodCalculator.minPriceForTargetNet(data, num('targetNet'), 'normal');
    $('outLanded').textContent = money(result.landedCost);
    $('outOrder').textContent = money(result.orderTotal);
    $('outListing').textContent = money(result.fees.listing);
    $('outTxn').textContent = money(result.fees.transaction);
    $('outProc').textContent = money(result.fees.processing);
    $('outAds').textContent =
      money(result.fees.offsiteAds) + (result.fees.offsiteAdsCapped ? ' capped' : '');
    $('outNormal').textContent = money(result.normalNet);
    $('outOffsite').textContent = money(result.offsiteNet);
    $('outMinPrice').textContent = minPrice.possible ? money(minPrice.price) : 'Not possible';
    $('outTargetPrice').textContent = target.possible ? money(target.price) : 'Not possible';
    $('verdict').className = 'verdict ' + (result.floors.bothPass ? 'pass' : 'fail');
    $('verdict').textContent = result.floors.bothPass
      ? 'PASS: normal net ' + money(result.normalNet) + ', Offsite Ads net ' + money(result.offsiteNet)
      : 'FAIL: normal net ' + money(result.normalNet) + ', Offsite Ads net ' + money(result.offsiteNet);
  }
  function renderTags() {
    var live = $('liveTags').value;
    var approved = $('approvedTags').value;
    var checked = PodTags.checkTags(live);
    $('tagCount').textContent = checked.count + ' / 13 tags';
    var list = $('tagIssues');
    list.innerHTML = '';
    checked.issues.forEach(function (issue) {
      var li = document.createElement('li');
      li.className = issue.level;
      li.textContent = issue.message;
      list.appendChild(li);
    });
    var diffBox = $('diffLists');
    diffBox.innerHTML = '';
    if (!approved.trim()) {
      $('diffStatus').textContent = 'Paste approved tags to compare.';
      return;
    }
    var diff = PodTags.diffApproved(live, approved);
    $('diffStatus').textContent =
      diff.status === 'match'
        ? 'Live tags match the approved list.'
        : diff.status === 'reordered'
          ? 'Same tags, different order.'
          : 'Live tags do not match the approved list.';
    function add(title, items) {
      if (!items.length) return;
      var p = document.createElement('p');
      p.textContent = title + ': ' + items.join(', ');
      diffBox.appendChild(p);
    }
    add('Missing', diff.missing);
    add('Extra', diff.extra);
    add(
      'Reordered',
      diff.reordered.map(function (row) {
        return row.tag;
      })
    );
  }
  document.querySelectorAll('input, select, textarea').forEach(function (el) {
    el.addEventListener('input', function () {
      renderProfit();
      renderTags();
    });
  });
  renderProfit();
  renderTags();
})();
