// All user-facing text. The UI is Greek only, so there is no i18n framework.

export const t = {
  appName: 'Ace Check-in',

  login: {
    title: 'Σύνδεση',
    subtitle: 'Εισάγετε τον κωδικό της γραμματείας',
    password: 'Κωδικός',
    submit: 'Σύνδεση',
    submitting: 'Σύνδεση…',
    wrongPassword: 'Λάθος κωδικός',
    notConfigured: 'Η σύνδεση δεν έχει ρυθμιστεί στον διακομιστή',
  },

  home: {
    logout: 'Αποσύνδεση',
    placeholder: 'Η αναζήτηση μελών, οι παρουσίες και οι πληρωμές θα εμφανίζονται εδώ.',
  },

  errors: {
    network: 'Δεν υπάρχει σύνδεση με τον διακομιστή',
    generic: 'Κάτι πήγε στραβά. Δοκιμάστε ξανά.',
    retry: 'Δοκιμάστε ξανά',
  },

  loading: 'Φόρτωση…',
} as const;
