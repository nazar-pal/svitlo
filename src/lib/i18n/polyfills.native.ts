// Hermes on iOS lacks Intl.PluralRules, without which i18next picks the wrong
// Ukrainian plural form. Must load before i18next initialises.
import '@formatjs/intl-pluralrules/polyfill-force.js'
import '@formatjs/intl-pluralrules/locale-data/en.js'
import '@formatjs/intl-pluralrules/locale-data/uk.js'
