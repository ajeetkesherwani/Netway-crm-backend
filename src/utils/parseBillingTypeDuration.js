const parseBillingTypeDuration = (billingTypeName) => {
  if (typeof billingTypeName !== "string") return null;

  const normalizedName = billingTypeName.toLowerCase().replace(/[-_]/g, " ");
  const durationPattern = /(\d+)\s*(years?|yrs?|yr|months?|mos?|mo|quarters?)\b/g;
  const matches = [...normalizedName.matchAll(durationPattern)];
  let explicitMonths = 0;
  let freeMonths = 0;

  matches.forEach((match, index) => {
    const amount = Number(match[1]);
    const unit = match[2];
    const nextMatchIndex = matches[index + 1]?.index ?? normalizedName.length;
    const isFree = /\bfree\b/.test(
      normalizedName.slice(match.index + match[0].length, nextMatchIndex)
    );
    const months = unit.startsWith("year")
      || unit === "yr"
      || unit.startsWith("yr")
      ? amount * 12
      : unit.startsWith("quarter")
        ? amount * 3
        : amount;

    if (isFree) {
      freeMonths += months;
    } else {
      explicitMonths += months;
    }
  });

  let namedCycleMonths = 0;
  if (/\bhalf\s+year(?:ly)?\b|\bsemi\s+annual(?:ly)?\b/.test(normalizedName)) {
    namedCycleMonths = 6;
  } else if (/\bquarter(?:ly)?\b/.test(normalizedName)) {
    namedCycleMonths = 3;
  } else if (/\b(?:yearly|annually|annual)\b/.test(normalizedName)) {
    namedCycleMonths = 12;
  } else if (/\bmonthly\b/.test(normalizedName)) {
    namedCycleMonths = 1;
  }

  const duration = Math.max(explicitMonths, namedCycleMonths) + freeMonths;
  return Number.isInteger(duration) && duration > 0 ? duration : null;
};

module.exports = parseBillingTypeDuration;
