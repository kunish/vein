// What `node/boot/intl.js` needs of ICU. Text comes in as UTF-16 with its length or as a BCP 47 tag; each call leaves its
// answer in `out`, where `vi_text` and `vi_spans` find it.
#include <unicode/brkiter.h>
#include <unicode/calendar.h>
#include <unicode/coll.h>
#include <unicode/decimfmt.h>
#include <unicode/dtitvfmt.h>
#include <unicode/dtptngen.h>
#include <unicode/fieldpos.h>
#include <unicode/formattedvalue.h>
#include <unicode/gregocal.h>
#include <unicode/listformatter.h>
#include <unicode/localebuilder.h>
#include <unicode/localpointer.h>
#include <unicode/locdspnm.h>
#include <unicode/numberformatter.h>
#include <unicode/numberrangeformatter.h>
#include <unicode/numsys.h>
#include <unicode/plurrule.h>
#include <unicode/reldatefmt.h>
#include <unicode/smpdtfmt.h>
#include <unicode/strenum.h>
#include <unicode/timezone.h>
#include <unicode/ucurr.h>
#include <unicode/uloc.h>
#include <unicode/uscript.h>
#include <unicode/utypes.h>
#include <unicode/uversion.h>
#include <cstring>
#include <string>
#include <vector>
using namespace icu;
typedef const char16_t* Text;
static thread_local UnicodeString out;
static thread_local std::vector<int32_t> spans;
static int give(const std::string& s) { out = UnicodeString::fromUTF8(s); return 1; }
static int fail() { out.remove(); return 0; }
static Locale loc(const char* tag) { UErrorCode e = U_ZERO_ERROR; Locale l = Locale::forLanguageTag(tag, e); return U_FAILURE(e) ? Locale("en-US") : l; }
static UnicodeString in(Text s, int n) { return UnicodeString(false, s, n); }

// A formatted value and where its parts are: category, field, start, end.
static int value(const FormattedValue& v) {
  UErrorCode e = U_ZERO_ERROR; out = v.toString(e); spans.clear(); if (U_FAILURE(e)) return fail();
  ConstrainedFieldPosition at; while (v.nextPosition(at, e) && U_SUCCESS(e)) { spans.push_back(at.getCategory()); spans.push_back(at.getField()); spans.push_back(at.getStart()); spans.push_back(at.getLimit()); }
  return 1;
}

extern "C" {
const char16_t* vi_text() { return out.getBuffer(); }
int vi_length() { return out.length(); }
const int32_t* vi_spans() { return spans.data(); }
int vi_count() { return (int)spans.size(); }
void vi_versions() { UVersionInfo v; char s[U_MAX_VERSION_STRING_LENGTH]; u_getUnicodeVersion(v); u_versionToString(v, s); give(s); }

void vi_set_default(const char* posix) { UErrorCode e = U_ZERO_ERROR; Locale l = Locale::createCanonical(posix); if (!l.isBogus()) Locale::setDefault(l, e); }
int vi_default() { UErrorCode e = U_ZERO_ERROR; std::string s = Locale::getDefault().toLanguageTag<std::string>(e); return U_FAILURE(e) ? fail() : give(s); }

int vi_canon(const char* tag) {
  UErrorCode e = U_ZERO_ERROR; Locale l = Locale::forLanguageTag(tag, e); l.canonicalize(e); if (U_FAILURE(e) || l.isBogus()) return fail();
  l = LocaleBuilder().setLocale(l).build(e); l.canonicalize(e); if (U_FAILURE(e) || l.isBogus()) return fail();
  std::string s = l.toLanguageTag<std::string>(e); return U_FAILURE(e) ? fail() : give(s);
}
int vi_likely(const char* tag, int less) {
  UErrorCode e = U_ZERO_ERROR; Locale l = loc(tag); if (less) l.minimizeSubtags(e); else l.addLikelySubtags(e); if (U_FAILURE(e) || l.isBogus()) return fail();
  std::string s = l.toLanguageTag<std::string>(e); return U_FAILURE(e) ? fail() : give(s);
}
static int each(StringEnumeration* l, const char* type) {
  UErrorCode e = U_ZERO_ERROR; std::string s; if (!l) return fail(); int n; const char* x;
  while ((x = l->next(&n, e)) && U_SUCCESS(e)) { const char* y = type ? uloc_toUnicodeLocaleType(type, x) : x; if (y) { s += y; s += '\n'; } }
  delete l; return give(s);
}
// 0 calendars, 1 collations, 2 all numbering systems, 3 the locale's own, 4 time zones of a region, 5 all time zones, 6 all collations, 7 all calendars.
int vi_list(int what, const char* tag, const char* arg) {
  UErrorCode e = U_ZERO_ERROR; Locale l = loc(tag);
  switch (what) {
    case 0: return each(Calendar::getKeywordValuesForLocale("calendar", l, true, e), "ca");
    case 1: return each(Collator::getKeywordValuesForLocale("collation", l, true, e), "co");
    case 2: { StringEnumeration* names = NumberingSystem::getAvailableNames(e); std::string s; int n; const char* x; while (names && (x = names->next(&n, e))) { UErrorCode f = U_ZERO_ERROR; LocalPointer<NumberingSystem> y(NumberingSystem::createInstanceByName(x, f)); if (U_SUCCESS(f) && !y->isAlgorithmic()) { s += x; s += '\n'; } } delete names; return give(s); }
    case 3: { LocalPointer<NumberingSystem> y(NumberingSystem::createInstance(l, e)); return U_FAILURE(e) ? fail() : give(y->getName()); }
    case 4: return each(TimeZone::createTimeZoneIDEnumeration(UCAL_ZONE_TYPE_CANONICAL, arg, nullptr, e), nullptr);
    case 5: return each(TimeZone::createTimeZoneIDEnumeration(UCAL_ZONE_TYPE_ANY, nullptr, nullptr, e), nullptr);
    case 6: return each(Collator::getKeywordValues("collation", e), "co");
    case 7: return each(Calendar::getKeywordValuesForLocale("calendar", Locale("und"), false, e), "ca");
  }
  return fail();
}
int vi_available(int collations) {
  if (collations == 2) { UErrorCode e = U_ZERO_ERROR; StringEnumeration* a = PluralRules::getAvailableLocales(e); std::string s; int n; const char* x; while (a && (x = a->next(&n, e)) && U_SUCCESS(e)) { s += Locale(x).toLanguageTag<std::string>(e); s += '\n'; } delete a; return give(s); }
  int n = 0; const Locale* l = collations ? Collator::getAvailableLocales(n) : Locale::getAvailableLocales(n); std::string s;
  for (int i = 0; i < n; i++) {
    UErrorCode e = U_ZERO_ERROR; std::string t = l[i].toLanguageTag<std::string>(e); if (U_FAILURE(e)) continue; s += t; s += '\n';
    if (l[i].getScript()[0] && l[i].getCountry()[0]) { s += l[i].getLanguage(); s += '-'; s += l[i].getCountry(); s += '\n'; }
  }
  return give(s);
}
// Whether text runs from the right: 1, 0, or -1 when that isn't known.
int vi_rtl(const char* tag) { Locale l = loc(tag); return l.isRightToLeft(); }
int vi_week(const char* tag) {
  UErrorCode e = U_ZERO_ERROR; LocalPointer<Calendar> c(Calendar::createInstance(loc(tag), e)); if (U_FAILURE(e)) return fail();
  spans.clear(); spans.push_back(c->getFirstDayOfWeek(e)); spans.push_back(c->getMinimalDaysInFirstWeek());
  for (int d = 1; d <= 7; d++) { UCalendarWeekdayType t = c->getDayOfWeekType((UCalendarDaysOfWeek)d, e); if (t != UCAL_WEEKDAY) spans.push_back(d); }
  return 1;
}

// Numbers.
void* vi_number(const char* tag, Text skeleton, int n) {
  UErrorCode e = U_ZERO_ERROR; UParseError at; number::LocalizedNumberFormatter f = number::NumberFormatter::forSkeleton(in(skeleton, n), at, e).locale(loc(tag)); if (U_FAILURE(e)) return nullptr;
  return new number::LocalizedNumberFormatter(std::move(f));
}
static number::FormattedNumber number_of(void* f, const double* x, const char* digits, UErrorCode& e) { auto* g = (number::LocalizedNumberFormatter*)f; return digits ? g->formatDecimal(digits, e) : g->formatDouble(*x, e); }
int vi_format(void* f, const double* x, const char* digits) { UErrorCode e = U_ZERO_ERROR; auto v = number_of(f, x, digits, e); return U_FAILURE(e) ? fail() : value(v); }
void* vi_number_range(const char* tag, Text skeleton, int n) {
  UErrorCode e = U_ZERO_ERROR; UParseError at; auto f = number::NumberFormatter::forSkeleton(in(skeleton, n), at, e); if (U_FAILURE(e)) return nullptr;
  return new number::LocalizedNumberRangeFormatter(number::UnlocalizedNumberRangeFormatter().numberFormatterBoth(f).identityFallback(UNUM_IDENTITY_FALLBACK_APPROXIMATELY).locale(loc(tag)));
}
static Formattable amount(const double* x, const char* digits, UErrorCode& e) { return digits ? Formattable(StringPiece(digits), e) : Formattable(*x); }
int vi_format_range(void* f, const double* x, const char* dx, const double* y, const char* dy) {
  UErrorCode e = U_ZERO_ERROR; auto v = ((number::LocalizedNumberRangeFormatter*)f)->formatFormattableRange(amount(x, dx, e), amount(y, dy, e), e); return U_FAILURE(e) ? fail() : value(v);
}
int vi_currency_digits(Text code) { UErrorCode e = U_ZERO_ERROR; int n = ucurr_getDefaultFractionDigits(code, &e); return U_FAILURE(e) ? 2 : n; }

void* vi_plural(const char* tag, int ordinal) { UErrorCode e = U_ZERO_ERROR; auto* r = PluralRules::forLocale(loc(tag), ordinal ? UPLURAL_TYPE_ORDINAL : UPLURAL_TYPE_CARDINAL, e); return U_FAILURE(e) ? nullptr : r; }
int vi_select(void* r, void* f, const double* x, const char* digits) { UErrorCode e = U_ZERO_ERROR; auto v = number_of(f, x, digits, e); out = ((PluralRules*)r)->select(v, e); return U_SUCCESS(e); }
int vi_select_range(void* r, void* f, const double* x, const char* dx, const double* y, const char* dy) { UErrorCode e = U_ZERO_ERROR; auto v = ((number::LocalizedNumberRangeFormatter*)f)->formatFormattableRange(amount(x, dx, e), amount(y, dy, e), e); out = ((PluralRules*)r)->select(v, e); return U_SUCCESS(e); }
int vi_keywords(void* r) { UErrorCode e = U_ZERO_ERROR; return each(((PluralRules*)r)->getKeywords(e), nullptr); }

void* vi_relative(const char* tag, int style) {
  UErrorCode e = U_ZERO_ERROR; Locale l = loc(tag); NumberFormat* n = NumberFormat::createInstance(l, UNUM_DECIMAL, e); if (U_FAILURE(e)) return nullptr;
  if (auto* d = dynamic_cast<DecimalFormat*>(n)) d->setMinimumGroupingDigits(UNUM_MINIMUM_GROUPING_DIGITS_AUTO);
  auto* r = new RelativeDateTimeFormatter(l, n, (UDateRelativeDateTimeFormatterStyle)style, UDISPCTX_CAPITALIZATION_NONE, e); return U_FAILURE(e) ? nullptr : r;
}
int vi_relate(void* r, const double* x, int unit, int words) {
  UErrorCode e = U_ZERO_ERROR; auto* f = (RelativeDateTimeFormatter*)r; auto v = words ? f->formatToValue(*x, (URelativeDateTimeUnit)unit, e) : f->formatNumericToValue(*x, (URelativeDateTimeUnit)unit, e); return U_FAILURE(e) ? fail() : value(v);
}

void* vi_joiner(const char* tag, int type, int width) { UErrorCode e = U_ZERO_ERROR; auto* f = ListFormatter::createInstance(loc(tag), (UListFormatterType)type, (UListFormatterWidth)width, e); return U_FAILURE(e) ? nullptr : f; }
int vi_join(void* f, Text all, const int32_t* ends, int n) {
  std::vector<UnicodeString> l; int at = 0; for (int i = 0; i < n; i++) { l.push_back(UnicodeString(all + at, ends[i] - at)); at = ends[i]; }
  UErrorCode e = U_ZERO_ERROR; auto v = ((ListFormatter*)f)->formatStringsToValue(l.data(), n, e); return U_FAILURE(e) ? fail() : value(v);
}

// Names. `type`: 0 language, 1 region, 2 script, 3 currency, 4 calendar, 5 a part of a date.
void* vi_names(const char* tag, int width, int dialect) {
  UDisplayContext how[4] = { dialect ? UDISPCTX_DIALECT_NAMES : UDISPCTX_STANDARD_NAMES, UDISPCTX_CAPITALIZATION_NONE, width == 0 ? UDISPCTX_LENGTH_FULL : UDISPCTX_LENGTH_SHORT, UDISPCTX_NO_SUBSTITUTE };
  return LocaleDisplayNames::createInstance(loc(tag), how, 4);
}
int vi_name(void* f, const char* tag, int type, int width, const char* code) {
  UErrorCode e = U_ZERO_ERROR; auto* d = (LocaleDisplayNames*)f; out.remove();
  switch (type) {
    case 0: { Locale l = Locale::forLanguageTag(code, e); if (U_FAILURE(e) || l.isBogus()) return fail(); d->localeDisplayName(l, out); break; }
    case 1: d->regionDisplayName(code, out); break;
    case 2: d->scriptDisplayName(code, out); break;
    case 3: { UnicodeString c(code, -1, US_INV); int n = 0; const char16_t* s = ucurr_getName(c.getTerminatedBuffer(), loc(tag).getName(), UCURR_LONG_NAME, nullptr, &n, &e); if (U_FAILURE(e) || e == U_USING_DEFAULT_WARNING) return fail(); out = UnicodeString(s, n); break; }
    case 4: { const char* old = uloc_toLegacyType("calendar", code); d->keyValueDisplayName("calendar", old ? old : code, out); break; }
    case 5: { LocalPointer<DateTimePatternGenerator> g(DateTimePatternGenerator::createInstance(loc(tag), e)); if (U_FAILURE(e)) return fail(); out = g->getFieldDisplayName((UDateTimePatternField)atoi(code), (UDateTimePGDisplayWidth)width); break; }
  }
  return !out.isBogus() && out.length() != 0;
}

// Order. Attributes are pairs of attribute and value.
void* vi_collator(const char* tag, const int32_t* set, int n) {
  UErrorCode e = U_ZERO_ERROR; Collator* c = Collator::createInstance(loc(tag), e); if (U_FAILURE(e)) return nullptr;
  for (int i = 0; i < n; i += 2) if (set[i] == -1) c->setStrength((Collator::ECollationStrength)set[i + 1]); else c->setAttribute((UColAttribute)set[i], (UColAttributeValue)set[i + 1], e);
  return c;
}
int vi_compare(void* c, Text a, int n, Text b, int m) { UErrorCode e = U_ZERO_ERROR; return ((Collator*)c)->compare(a, n, b, m, e); }
int vi_collation(void* c, int attribute) { UErrorCode e = U_ZERO_ERROR; return ((Collator*)c)->getAttribute((UColAttribute)attribute, e); }

// Where text may be divided: all the places, each with the status of what ends there.
int vi_segments(const char* tag, int kind, Text s, int n) {
  UErrorCode e = U_ZERO_ERROR; Locale l = loc(tag); LocalPointer<BreakIterator> b(kind == 0 ? BreakIterator::createCharacterInstance(l, e) : kind == 1 ? BreakIterator::createWordInstance(l, e) : BreakIterator::createSentenceInstance(l, e)); if (U_FAILURE(e)) return 0;
  UnicodeString t = in(s, n); b->setText(t); spans.clear(); for (int at = b->first(); at != BreakIterator::DONE; at = b->next()) { spans.push_back(at); spans.push_back(at ? b->getRuleStatus() : 0); } return 1;
}

// Dates.
struct Dates { Locale l; SimpleDateFormat* f; DateIntervalFormat* span; UnicodeString skeleton; };
static thread_local std::string lastTag; static thread_local DateTimePatternGenerator* last = nullptr;
static DateTimePatternGenerator* patterns(const char* tag) { if (last && lastTag == tag) return last; delete last; UErrorCode e = U_ZERO_ERROR; last = DateTimePatternGenerator::createInstance(loc(tag), e); lastTag = tag; return last; }
int vi_hour_cycle(const char* tag) { UErrorCode e = U_ZERO_ERROR; auto* g = patterns(tag); return g ? g->getDefaultHourCycle(e) : 1; }
int vi_best_pattern(const char* tag, Text skeleton, int n) { UErrorCode e = U_ZERO_ERROR; auto* g = patterns(tag); if (!g) return fail(); out = g->getBestPattern(in(skeleton, n), UDATPG_MATCH_HOUR_FIELD_LENGTH, e); return U_SUCCESS(e); }
int vi_skeleton(Text pattern, int n) { UErrorCode e = U_ZERO_ERROR; UnicodeString s = in(pattern, n); out = DateTimePatternGenerator::staticGetSkeleton(s, e); return U_SUCCESS(e); }
int vi_style_pattern(const char* tag, int date, int time) {
  LocalPointer<DateFormat> f(date >= 0 && time >= 0 ? DateFormat::createDateTimeInstance((DateFormat::EStyle)date, (DateFormat::EStyle)time, loc(tag)) : date >= 0 ? DateFormat::createDateInstance((DateFormat::EStyle)date, loc(tag)) : DateFormat::createTimeInstance((DateFormat::EStyle)time, loc(tag)));
  if (f.isNull()) return fail(); ((SimpleDateFormat*)f.getAlias())->toPattern(out); return 1;
}
static TimeZone* zone(const char* id) { return TimeZone::createTimeZone(UnicodeString(id, -1, US_INV)); }
static void proleptic(Calendar* c) { UErrorCode e = U_ZERO_ERROR; if (auto* g = dynamic_cast<GregorianCalendar*>(c)) g->setGregorianChange(-8.64e15, e); }
void* vi_dates(const char* tag, Text pattern, int n, const char* tz) {
  UErrorCode e = U_ZERO_ERROR; Locale l = loc(tag); auto* f = new SimpleDateFormat(UnicodeString(pattern, n), l, e); if (U_FAILURE(e)) { delete f; return nullptr; }
  Calendar* c = Calendar::createInstance(zone(tz), l, e); if (U_FAILURE(e)) { delete f; return nullptr; } proleptic(c); f->adoptCalendar(c);
  return new Dates{l, f, nullptr, UnicodeString()};
}
// ICU puts a narrow space before AM and PM, which JavaScript engines undo.
static void plain() { out.findAndReplace(UnicodeString((char16_t)0x202f), UnicodeString((char16_t)0x20)); }
int vi_date(void* h, const double* t) {
  UErrorCode e = U_ZERO_ERROR; auto* d = (Dates*)h; FieldPositionIterator i; FieldPosition p; out.remove(); d->f->format(*t, out, &i, e); if (U_FAILURE(e)) return fail();
  spans.clear(); while (i.next(p)) { spans.push_back(UFIELD_CATEGORY_DATE); spans.push_back(p.getField()); spans.push_back(p.getBeginIndex()); spans.push_back(p.getEndIndex()); } return 1;
}
int vi_date_range(void* h, const char* tag, Text skeleton, int n, const double* a, const double* b) {
  UErrorCode e = U_ZERO_ERROR; auto* d = (Dates*)h;
  if (!d->span) { d->span = DateIntervalFormat::createInstance(UnicodeString(skeleton, n), loc(tag), e); if (U_FAILURE(e)) return fail(); d->span->setTimeZone(d->f->getTimeZone()); }
  LocalPointer<Calendar> x(d->f->getCalendar()->clone()), y(d->f->getCalendar()->clone()); x->setTime(*a, e); y->setTime(*b, e);
  auto v = d->span->formatToValue(*x, *y, e); if (U_FAILURE(e) || !value(v)) return fail(); return 1;
}
int vi_zone(const char* id) { UErrorCode e = U_ZERO_ERROR; UBool known = false; TimeZone::getCanonicalID(UnicodeString(id, -1, US_INV), out, known, e); return U_SUCCESS(e) && known; }
int vi_zone_name(const char* id, const double* t) {
  UErrorCode e = U_ZERO_ERROR; LocalPointer<TimeZone> z(zone(id)); int32_t raw, dst; z->getOffset(*t, false, raw, dst, e); if (U_FAILURE(e)) return fail(); out.remove(); z->getDisplayName(dst != 0, TimeZone::LONG, Locale::getDefault(), out); return 1;
}
int vi_cased(const char* tag, int up, Text s, int n) { out = UnicodeString(s, n); if (up) out.toUpper(Locale(tag)); else out.toLower(Locale(tag)); return 1; }
int vi_currencies() { UErrorCode e = U_ZERO_ERROR; UEnumeration* l = ucurr_openISOCurrencies(UCURR_COMMON | UCURR_NON_DEPRECATED, &e); std::string s; int n; const char* x; while ((x = uenum_next(l, &n, &e)) && U_SUCCESS(e)) { s += x; s += '\n'; } uenum_close(l); return give(s); }

void vi_free(int what, void* h) {
  switch (what) {
    case 0: delete (number::LocalizedNumberFormatter*)h; break; case 1: delete (number::LocalizedNumberRangeFormatter*)h; break; case 2: delete (PluralRules*)h; break;
    case 3: delete (RelativeDateTimeFormatter*)h; break; case 4: delete (ListFormatter*)h; break; case 5: delete (LocaleDisplayNames*)h; break; case 6: delete (Collator*)h; break;
    case 7: { auto* d = (Dates*)h; delete d->f; delete d->span; delete d; break; }
  }
}
}
