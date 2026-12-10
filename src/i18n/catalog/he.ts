// Hebrew names and cues for the catalog (Hebrew language support spec AC10).
// Display copy, not catalog data: the seed stays English and the server never
// shows a name, so the translations live here, one entry per slug, like the
// exercise illustrations. catalog.test.ts fails if an entry is missing or extra.
// Only the shape letters Y, T, W and V may appear in Latin script (spec AC9,
// as amended for Prone Y-T-W and the pike cue).

export interface CatalogTranslation {
  exercises: Record<string, { name: string; cues: string }>
  programs: Record<string, { name: string; description: string }>
  /** Keyed by the English day name, which every program shares. */
  dayNames: Record<string, string>
}

export const heCatalog: CatalogTranslation = {
  exercises: {
    wall_push_up: { name: 'שכיבת סמיכה על הקיר', cues: 'ידיים על הקיר בגובה הכתפיים, גוף ישר, חזה אל הקיר.' },
    incline_push_up: { name: 'שכיבת סמיכה בשיפוע', cues: 'ידיים על שולחן יציב או על השיש. הורד את החזה עד הקצה.' },
    knee_push_up: { name: 'שכיבת סמיכה על הברכיים', cues: 'קו ישר מהברכיים עד הראש. מרפקים בזווית של כ־45 מעלות.' },
    push_up: { name: 'שכיבת סמיכה', cues: 'גוף נוקשה, חזה עד גובה אגרוף מהרצפה, יישור ידיים מלא.' },
    decline_push_up: { name: 'שכיבת סמיכה ברגליים מוגבהות', cues: 'רגליים על כיסא או ספה. אל תיתן לאגן לשקוע.' },
    diamond_push_up: { name: 'שכיבת סמיכה יהלום', cues: 'ידיים צמודות מתחת לחזה, מרפקים קרובים לגוף.' },
    archer_push_up: { name: 'שכיבת סמיכה קשת', cues: 'ידיים רחבות, העבר את המשקל ליד אחת, היד השנייה ישרה.' },
    pike_push_up: {
      name: 'שכיבת סמיכה פייק',
      cues: 'אגן גבוה, גוף בצורת V הפוכה. הורד את הראש לכיוון הרצפה בין הידיים.',
    },
    elevated_pike_push_up: { name: 'שכיבת סמיכה פייק מוגבהת', cues: 'רגליים על כיסא, אגן מעל הכתפיים. ירידה מבוקרת.' },
    chair_assisted_squat: {
      name: 'סקוואט בעזרת כיסא',
      cues: 'שב לאחור עד שתיגע בכיסא, וקום בלי עזרת הידיים אם אפשר.',
    },
    bodyweight_squat: {
      name: 'סקוואט במשקל גוף',
      cues: 'רגליים ברוחב הכתפיים, אגן מתחת לברכיים אם נוח, עקבים על הרצפה.',
    },
    split_squat: { name: 'סקוואט מפוצל', cues: 'עמידת צעד, ברך אחורית לכיוון הרצפה, עקב קדמי צמוד לרצפה.' },
    bulgarian_split_squat: { name: 'סקוואט בולגרי', cues: 'רגל אחורית על כיסא. רד לאט, ודחוף דרך העקב הקדמי.' },
    assisted_pistol_squat: {
      name: 'סקוואט על רגל אחת בעזרה',
      cues: 'רגל אחת, החזק במשקוף לשיווי משקל. בהתחלה שב אל כיסא נמוך.',
    },
    glute_bridge: { name: 'גשר עכוז', cues: 'כפות רגליים על הרצפה, כווץ את הישבן כדי להרים את האגן, עצור למעלה.' },
    single_leg_glute_bridge: { name: 'גשר עכוז על רגל אחת', cues: 'רגל אחת על הרצפה, השנייה ישרה. שמור על אגן ישר.' },
    elevated_single_leg_hip_thrust: {
      name: 'דחיקת אגן על רגל אחת עם גב מוגבה',
      cues: 'גב עליון על קצה הספה, רגל אחת על הרצפה, יישור מלא של האגן.',
    },
    calf_raise: {
      name: 'הרמת עקבים',
      cues: 'עלה גבוה על קצות האצבעות, עצור שנייה, ורד לאט. היעזר בקיר לשיווי משקל.',
    },
    single_leg_calf_raise: { name: 'הרמת עקבים על רגל אחת', cues: 'על קצה מדרגה אם יש, לטווח תנועה מלא.' },
    superman: { name: 'סופרמן', cues: 'שכיבה על הבטן, הרם חזה ורגליים, כווץ שכמות, החזק 2 שנ׳.' },
    reverse_snow_angel: {
      name: 'מלאך שלג הפוך',
      cues: 'שכיבה על הבטן, חזה מורם מעט, הזז את הידיים מהירכיים עד מעל הראש.',
    },
    prone_ytw: { name: 'Y-T-W בשכיבה', cues: 'שכיבה על הבטן, הרם ידיים בצורת Y, אחר כך T, אחר כך W = חזרה אחת.' },
    towel_door_row: {
      name: 'חתירה עם מגבת בדלת',
      cues: 'מגבת סביב שתי הידיות של דלת מלאה, והדלת חייבת להיות סגורה. עמוד בצד שבו הדלת נפתחת הרחק ממך, כך שהמשיכה לוחצת אותה לסגירה.',
    },
    table_inverted_row: {
      name: 'חתירה הפוכה מתחת לשולחן',
      cues: 'רק מתחת לשולחן כבד ויציב שלא יכול להתהפך. משוך את החזה אל הקצה.',
    },
    scapular_pull_up: {
      name: 'מתח שכמות',
      cues: 'תלייה על המוט בידיים ישרות. משוך את הכתפיים למטה ולאחור כדי להרים מעט את הגוף, ואז רד.',
    },
    negative_pull_up: {
      name: 'מתח שלילי',
      cues: 'קפוץ או עלה כך שהסנטר מעל המוט. רד לאט, 3–5 שנ׳, עד ידיים ישרות.',
    },
    pull_up: { name: 'מתח', cues: 'תלייה בידיים ישרות, כפות ידיים קדימה. משוך עד שהסנטר מעל המוט, ואז רד בשליטה.' },
    knee_plank: { name: 'פלאנק על הברכיים', cues: 'אמות וברכיים, קו ישר מהברכיים עד הראש.' },
    plank: { name: 'פלאנק', cues: 'אמות וקצות אצבעות הרגליים, כווץ ישבן, צלעות למטה.' },
    plank_shoulder_tap: { name: 'פלאנק עם נגיעות בכתף', cues: 'פלאנק גבוה, גע בכתף הנגדית, שמור על אגן יציב.' },
    long_lever_plank: { name: 'פלאנק מנוף ארוך', cues: 'מרפקים קדימה יותר מהכתפיים. קשה יותר ממה שזה נראה.' },
    dead_bug: {
      name: 'חיפושית מתה',
      cues: 'גב תחתון צמוד לרצפה. יישר לאט יד ורגל נגדיות, לסירוגין לאורך כל הזמן.',
    },
    tuck_hollow_hold: { name: 'החזקת הולו מכווצת', cues: 'גב תחתון צמוד, ברכיים מקופלות, כתפיים מורמות מהרצפה.' },
    hollow_hold: { name: 'החזקת הולו', cues: 'ידיים מעל הראש, רגליים ישרות ונמוכות, גב תחתון דבוק לרצפה.' },
    knee_side_plank: { name: 'פלאנק צד על הברכיים', cues: 'אמה וברך, אגן מורם בקו ישר.' },
    side_plank: { name: 'פלאנק צד', cues: 'אמה ורגליים אחת על השנייה, אגן גבוה.' },
    jumping_jacks: { name: 'ג׳אמפינג ג׳קס', cues: 'קל וקצבי. לגרסה בלי קפיצות, צעד הצידה במקום לקפוץ.' },
    mountain_climbers: { name: 'מטפסי הרים', cues: 'פלאנק גבוה, הבא ברכיים לחזה לסירוגין, אגן נמוך.' },
    half_burpee: { name: 'חצי ברפי', cues: 'סקוואט, ידיים לרצפה, קפוץ או צעד לאחור לפלאנק, חזור וקום.' },
    burpee: { name: 'ברפי', cues: 'ברפי מלא עם חזה לרצפה וקפיצה למעלה.' },
  },
  programs: {
    beginner_3x: {
      name: 'כל הגוף למתחילים',
      description: '2 סטים, חזרות מתונות, 60 שנ׳ מנוחה. בונים הרגל ולומדים את התנועות.',
    },
    intermediate_3x: {
      name: 'כל הגוף לבינוניים',
      description: '3 סטים, 8–12 חזרות, 75–90 שנ׳ מנוחה, ועוד תרגיל סיום קצר.',
    },
    advanced_3x: {
      name: 'כל הגוף למתקדמים',
      description: '3–4 סטים של גרסאות קשות, 90–120 שנ׳ מנוחה, תרגיל סיום לכושר.',
    },
  },
  dayNames: {
    'Push, legs and hips': 'דחיקה, רגליים ואגן',
    'Push, legs and core': 'דחיקה, רגליים וליבה',
    'Shoulders, legs and core': 'כתפיים, רגליים וליבה',
  },
}
