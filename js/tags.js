/**
 * Etsy tag checker: 13-slot / 20-character limits, character rules,
 * duplicate and near-duplicate detection, and live-vs-approved diffs.
 *
 * Character rules from Etsy Help, "How to Use Tags to Get Found in Search"
 * (checked Dec 20, 2026): letters, numbers, spaces; ' and - inside a tag
 * but not as the first character; listed accented letters allowed.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PodTags = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_TAGS = 13;
  var MAX_LEN = 20;
  var ALLOWED_ACCENTS =
    'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØŒÙÚÛÜÝÞßàáâãäåæçèéêëìíîïñòóôõöøœùúûüýþÿ';
  var ALLOWED_RE = new RegExp(
    '^[A-Za-z0-9' + ALLOWED_ACCENTS + " '\\-]+$"
  );

  function splitTags(text) {
    if (Array.isArray(text)) {
      return text.map(function (tag) {
        return String(tag == null ? '' : tag);
      });
    }
    var raw = String(text == null ? '' : text).replace(/\r\n/g, '\n');
    if (!raw.trim()) return [];
    var parts;
    if (raw.indexOf('\n') !== -1) {
      parts = raw.split('\n');
    } else if (raw.indexOf(',') !== -1) {
      parts = raw.split(',');
    } else if (raw.indexOf('|') !== -1) {
      parts = raw.split('|');
    } else {
      parts = [raw];
    }
    return parts.map(function (part) {
      return part.replace(/^\s+|\s+$/g, '');
    });
  }

  function normalizeTag(tag) {
    return String(tag || '')
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '')
      .toLowerCase();
  }

  function compactTag(tag) {
    return normalizeTag(tag).replace(/[\s\-']+/g, '');
  }

  function singularize(word) {
    var w = word;
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(sses|shes|ches|xes|zes)$/.test(w)) return w.slice(0, -2);
    if (/oes$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (/s$/.test(w) && !/ss$/.test(w) && !/us$/.test(w) && !/is$/.test(w)) {
      return w.slice(0, -1);
    }
    return w;
  }

  function stemPhrase(tag) {
    return normalizeTag(tag)
      .split(' ')
      .map(singularize)
      .join(' ');
  }

  function isPluralTwin(a, b) {
    var na = normalizeTag(a);
    var nb = normalizeTag(b);
    if (!na || !nb || na === nb) return false;
    return stemPhrase(na) === stemPhrase(nb);
  }

  function isNearDuplicate(a, b) {
    var na = normalizeTag(a);
    var nb = normalizeTag(b);
    if (!na || !nb || na === nb) return false;
    if (compactTag(na) === compactTag(nb)) return true;
    if (isPluralTwin(na, nb)) return true;
    return false;
  }

  function invalidReasons(tag) {
    var reasons = [];
    if (!tag) return reasons;
    if (tag.length > MAX_LEN) {
      reasons.push('Over 20 characters (' + tag.length + ')');
    }
    if (/^['\-]/.test(tag)) {
      reasons.push("Cannot start with ' or -");
    }
    if (!ALLOWED_RE.test(tag)) {
      reasons.push('Contains characters Etsy does not allow in tags');
    }
    return reasons;
  }

  function checkTags(text) {
    var parsed = splitTags(text);
    var filled = parsed.filter(function (tag) {
      return tag !== '';
    });
    var issues = [];
    var slots = [];
    var i;

    if (filled.length > MAX_TAGS) {
      issues.push({
        level: 'error',
        code: 'too_many',
        message:
          filled.length +
          ' tags found. Etsy allows 13. Extra tags will not all publish.',
      });
    }

    var emptySlots = Math.max(0, MAX_TAGS - filled.length);
    if (filled.length === 0) {
      issues.push({
        level: 'warn',
        code: 'empty',
        message: 'No tags pasted yet. Etsy listings can use 13 tags.',
      });
    } else if (emptySlots > 0) {
      issues.push({
        level: 'warn',
        code: 'empty_slots',
        message:
          emptySlots +
          ' empty slot' +
          (emptySlots === 1 ? '' : 's') +
          '. Unused tags are unused search matches.',
      });
    }

    var seenExact = {};
    for (i = 0; i < filled.length; i += 1) {
      var tag = filled[i];
      var slotIssues = [];
      var reasons = invalidReasons(tag);
      var r;
      for (r = 0; r < reasons.length; r += 1) {
        slotIssues.push(reasons[r]);
        issues.push({
          level: 'error',
          code: tag.length > MAX_LEN ? 'too_long' : 'invalid_chars',
          tag: tag,
          index: i,
          message: '"' + tag + '": ' + reasons[r],
        });
      }

      var key = normalizeTag(tag);
      if (seenExact[key] != null) {
        slotIssues.push('Duplicate of tag ' + (seenExact[key] + 1));
        issues.push({
          level: 'error',
          code: 'duplicate',
          tag: tag,
          index: i,
          message:
            '"' +
            tag +
            '" duplicates tag ' +
            (seenExact[key] + 1) +
            ' ("' +
            filled[seenExact[key]] +
            '").',
        });
      } else {
        seenExact[key] = i;
      }

      slots.push({
        index: i,
        tag: tag,
        length: tag.length,
        issues: slotIssues,
      });
    }

    for (i = 0; i < filled.length; i += 1) {
      var j;
      for (j = i + 1; j < filled.length; j += 1) {
        if (normalizeTag(filled[i]) === normalizeTag(filled[j])) continue;
        if (isNearDuplicate(filled[i], filled[j])) {
          var kind = isPluralTwin(filled[i], filled[j])
            ? 'singular/plural twin'
            : 'near-duplicate';
          issues.push({
            level: 'warn',
            code: isPluralTwin(filled[i], filled[j])
              ? 'plural_twin'
              : 'near_duplicate',
            tag: filled[j],
            index: j,
            message:
              '"' +
              filled[i] +
              '" and "' +
              filled[j] +
              '" look like a ' +
              kind +
              '.',
          });
          slots[j].issues.push(kind);
        }
      }
    }

    var errorCount = issues.filter(function (issue) {
      return issue.level === 'error';
    }).length;

    return {
      tags: filled,
      rawSlots: parsed,
      count: filled.length,
      maxTags: MAX_TAGS,
      emptySlots: emptySlots,
      slots: slots,
      issues: issues,
      errorCount: errorCount,
      ok: errorCount === 0 && filled.length > 0 && filled.length <= MAX_TAGS,
    };
  }

  function diffApproved(liveText, approvedText) {
    var live = splitTags(liveText).filter(Boolean);
    var approved = splitTags(approvedText).filter(Boolean);
    var liveNorm = live.map(normalizeTag);
    var approvedNorm = approved.map(normalizeTag);

    var missing = [];
    var extra = [];
    var i;
    var usedLive = {};

    for (i = 0; i < approved.length; i += 1) {
      var found = -1;
      var j;
      for (j = 0; j < liveNorm.length; j += 1) {
        if (!usedLive[j] && liveNorm[j] === approvedNorm[i]) {
          found = j;
          break;
        }
      }
      if (found === -1) missing.push(approved[i]);
      else usedLive[found] = true;
    }

    for (i = 0; i < live.length; i += 1) {
      if (!usedLive[i]) extra.push(live[i]);
    }

    var sameSet = missing.length === 0 && extra.length === 0;
    var sameOrder =
      sameSet &&
      liveNorm.length === approvedNorm.length &&
      liveNorm.every(function (tag, idx) {
        return tag === approvedNorm[idx];
      });

    var reordered = [];
    if (sameSet && !sameOrder) {
      for (i = 0; i < approved.length; i += 1) {
        var liveIndex = liveNorm.indexOf(approvedNorm[i]);
        if (liveIndex !== i) {
          reordered.push({
            tag: approved[i],
            approvedIndex: i,
            liveIndex: liveIndex,
          });
        }
      }
    }

    var status = 'match';
    if (!approved.length && !live.length) status = 'empty';
    else if (!approved.length) status = 'no_approved';
    else if (missing.length || extra.length) status = 'mismatch';
    else if (reordered.length) status = 'reordered';

    return {
      live: live,
      approved: approved,
      missing: missing,
      extra: extra,
      reordered: reordered,
      sameSet: sameSet,
      sameOrder: sameOrder,
      status: status,
      match: status === 'match',
    };
  }

  return {
    MAX_TAGS: MAX_TAGS,
    MAX_LEN: MAX_LEN,
    splitTags: splitTags,
    normalizeTag: normalizeTag,
    checkTags: checkTags,
    diffApproved: diffApproved,
    isNearDuplicate: isNearDuplicate,
    isPluralTwin: isPluralTwin,
  };
});
