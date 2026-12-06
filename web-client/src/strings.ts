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
    tooManyAttempts: 'Πολλές αποτυχημένες προσπάθειες. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.',
  },

  home: {
    logout: 'Αποσύνδεση',
  },

  search: {
    label: 'Αναζήτηση μέλους',
    placeholder: 'Όνομα ή αριθμός μέλους',
    hint: '↑ ↓ για επιλογή, Enter για άνοιγμα, Esc για καθαρισμό',
    searching: 'Αναζήτηση…',
    noResults: 'Δεν βρέθηκε μέλος',
    addNamed: (name: string) => `Νέο μέλος «${name}»`,
    addNew: 'Νέο μέλος',
  },

  card: {
    back: 'Πίσω στην αναζήτηση',
    memberNumber: (id: number) => `Μέλος #${id}`,
    amount: 'Ποσό πληρωμής (προαιρετικό)',
    amountPlaceholder: 'π.χ. 10 ή 7,50',
    checkIn: 'Καταχώρηση παρουσίας',
    checkInAndPay: (amount: string) => `Παρουσία + πληρωμή ${amount}`,
    payOnly: 'Μόνο πληρωμή',
    pay: (amount: string) => `Πληρωμή ${amount}`,
    saving: 'Αποθήκευση…',
    invalidAmount: 'Μη έγκυρο ποσό. Από 0,01 έως 1.000 €, έως δύο δεκαδικά.',
    paymentFailedAfterEntry:
      'Η παρουσία καταχωρήθηκε, αλλά η πληρωμή απέτυχε. Δοκιμάστε ξανά την πληρωμή.',
  },

  notice: {
    checkedIn: (name: string, time: string) => `Παρουσία: ${name} στις ${time}`,
    paid: (name: string, amount: string) => `Πληρωμή ${amount}: ${name}`,
    checkedInAndPaid: (name: string, amount: string, time: string) =>
      `Παρουσία + πληρωμή ${amount}: ${name} στις ${time}`,
    memberCreated: (name: string) => `Προστέθηκε νέο μέλος: ${name}`,
  },

  today: {
    title: 'Σήμερα',
    entries: 'Παρουσίες',
    payments: 'Πληρωμές',
    entryCount: (n: number) => (n === 1 ? '1 παρουσία' : `${n} παρουσίες`),
    noEntries: 'Καμία παρουσία ακόμα',
    noPayments: 'Καμία πληρωμή ακόμα',
    undo: 'Αναίρεση',
    confirmUndo: 'Σίγουρα;',
    undoEntry: (name: string) => `Αναίρεση παρουσίας: ${name}`,
    undoPayment: (name: string, amount: string) => `Αναίρεση πληρωμής: ${name} ${amount}`,
    checkedInBadge: (time: string) => `✓ σήμερα ${time}`,
    alreadyCheckedIn: (time: string) => `Έχει ήδη καταχωρηθεί παρουσία σήμερα στις ${time}.`,
  },

  addMember: {
    title: 'Νέο μέλος',
    name: 'Ονοματεπώνυμο',
    phone: 'Τηλέφωνο (προαιρετικό)',
    email: 'Email (προαιρετικό)',
    submit: 'Προσθήκη μέλους',
    saving: 'Αποθήκευση…',
    cancel: 'Ακύρωση',
    similar: 'Υπάρχουν ήδη μέλη με παρόμοιο όνομα. Μήπως είναι κάποιο από αυτά;',
    useExisting: 'Επιλογή',
  },

  errors: {
    network: 'Δεν υπάρχει σύνδεση με τον διακομιστή',
    notFound: 'Δεν βρέθηκε',
    invalid: 'Μη έγκυρα στοιχεία',
    generic: 'Κάτι πήγε στραβά. Δοκιμάστε ξανά.',
    retry: 'Δοκιμάστε ξανά',
  },

  loading: 'Φόρτωση…',
} as const;
