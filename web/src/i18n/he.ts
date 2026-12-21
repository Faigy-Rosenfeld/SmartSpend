// The single Hebrew resource file (ADR-0027 §4, ADR-0002). Same wording as the Android strings.
export const he = {
  appName: "SmartSpend",

  // Screens (Android S1-17)
  loginTitle: "כניסה לחשבון",
  registerTitle: "יצירת חשבון",
  emailLabel: "אימייל",
  passwordLabel: "סיסמה",
  displayNameLabel: "שם תצוגה (לא חובה)",
  loginButton: "התחברות",
  registerButton: "הרשמה",
  goToRegister: "אין לך חשבון? הרשמה",
  goToLogin: "יש לך כבר חשבון? התחברות",
  showPasswordLabel: "הצג סיסמה",
  hidePasswordLabel: "הסתר סיסמה",
  showPasswordText: "הצג",
  hidePasswordText: "הסתר",
  loading: "טוען",
  logoutButton: "התנתקות",
  signedInMessage: "התחברת בהצלחה",

  // Notices on the sign-in screen after the session ended
  sessionExpired: "פג תוקף ההתחברות. יש להתחבר מחדש",
  logoutServerFailed: "התנתקת במכשיר, אך לא ניתן היה לסגור את ההתחברות בשרת",

  // Errors, chosen by the error code; the server message text is never shown (AC-01.17)
  errorNetwork: "אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב",
  errorValidation: "הפרטים שהוזנו אינם תקינים",
  errorUnauthenticated: "ההתחברות אינה תקפה. יש להתחבר מחדש",
  errorInvalidCredentials: "האימייל או הסיסמה שגויים",
  errorEmailTaken: "כתובת האימייל כבר רשומה",
  errorRateLimited: "בוצעו יותר מדי ניסיונות. נסו שוב מאוחר יותר",
  errorRateLimitedSeconds: "בוצעו יותר מדי ניסיונות. נסו שוב בעוד {{seconds}} שניות",
  errorInternal: "אירעה תקלה בשרת. נסו שוב מאוחר יותר",
  errorServiceUnavailable: "השירות אינו זמין כרגע. נסו שוב מאוחר יותר",
  errorAppUpdateRequired: "יש לעדכן את האפליקציה כדי להמשיך",
  errorGeneric: "אירעה שגיאה. נסו שוב",

  // Field hints: from the server details, and the same early check made in the browser
  fieldEmailRequired: "יש להזין כתובת אימייל",
  fieldEmailInvalid: "כתובת האימייל אינה תקינה",
  fieldEmailTooLong: "כתובת האימייל ארוכה מדי",
  fieldPasswordRequired: "יש להזין סיסמה",
  fieldPasswordTooShort: "הסיסמה קצרה מדי. נדרשים לפחות 10 תווים",
  fieldPasswordTooLong: "הסיסמה ארוכה מדי. מותרים עד 128 תווים",
  fieldPasswordTooCommon: "הסיסמה נפוצה מדי. בחרו סיסמה אחרת",
  fieldDisplayNameTooLong: "השם ארוך מדי. מותרים עד 50 תווים",
  fieldInvalid: "הערך שהוזן אינו תקין",
};
