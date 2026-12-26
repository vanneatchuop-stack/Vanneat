const KHMER_MONTHS = [
  "មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា",
  "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ",
];
const khmerDigits = (n) => String(n).replace(/\d/g, (d) => "០១២៣៤៥៦៧៨៩"[d]);

// key: [English, Khmer]
const STRINGS = {
  // App
  heading: ["Photo report", "របាយការណ៍រូបថត"],
  language: ["Language", "ភាសា"],
  startOver: ["Start over", "ចាប់ផ្តើមឡើងវិញ"],
  saved: ["Saved on this phone", "បានរក្សាទុកក្នុងទូរសព្ទនេះ"],
  title: ["Report title", "ចំណងជើង"],
  project: ["Project name", "ឈ្មោះគម្រោង"],
  location: ["Location", "ទីតាំង"],
  useLocation: ["Use my location", "ប្រើទីតាំងរបស់ខ្ញុំ"],
  locating: ["Finding where you are…", "កំពុងស្វែងរកទីតាំងរបស់អ្នក…"],
  located: ["Check that the location is right. Map data © OpenStreetMap", "សូមពិនិត្យថាទីតាំងត្រឹមត្រូវ។ ទិន្នន័យផែនទី © OpenStreetMap"],
  locatedPoint: ["No place name was found, so your exact position was filled in.", "រកមិនឃើញឈ្មោះទីកន្លែងទេ ដូច្នេះបានបំពេញជាលេខទីតាំង។"],
  number: ["Report no.", "លេខ"],
  date: ["Date", "កាលបរិច្ឆេទ"],
  author: ["Prepared by", "រៀបចំដោយ"],
  optional: ["Optional", "មិនបង្ខំ"],
  photos: ["Photos", "រូបថត"],
  hint: ["Add up to 40 photos. Write the captions yourself, or let AI do it.", "បន្ថែមរូបថតបានច្រើនបំផុត 40។ សរសេរការពិពណ៌នាដោយខ្លួនឯង ឬឱ្យ AI សរសេរ។"],
  camera: ["Take photo", "ថតរូប"],
  gallery: ["Choose photos", "ជ្រើសរើសរូបថត"],
  describe: ["Let AI write the missing captions", "ឱ្យ AI សរសេរការពិពណ៌នាដែលខ្វះ"],
  describing: [(i, n) => `AI is writing… ${i} of ${n}`, (i, n) => `AI កំពុងសរសេរ… ${i}/${n}`],
  described: ["AI wrote the captions. Please check them.", "AI បានសរសេរការពិពណ៌នារួចហើយ។ សូមពិនិត្យ។"],
  notDescribed: [
    (n) => `${n === 1 ? "One photo" : `${n} photos`} got no caption. Tap the star again.`,
    (n) => `រូបថត ${n} មិនទាន់មានការពិពណ៌នាទេ។ សូមចុចរូបផ្កាយម្តងទៀត។`,
  ],
  aiUsedUp: ["The free AI for today is used up. It works again tomorrow.", "AI ឥតគិតថ្លៃសម្រាប់ថ្ងៃនេះអស់ហើយ។ វានឹងប្រើបានវិញនៅថ្ងៃស្អែក។"],
  summary: ["Summary", "សេចក្តីសង្ខេប"],
  sign: ["Signature lines at the end", "កន្លែងចុះហត្ថលេខានៅចុងរបាយការណ៍"],
  checkedBy: ["Checked by", "ពិនិត្យដោយ"],
  signature: ["Signature", "ហត្ថលេខា"],
  keptSignature: ["Kept on this phone for your next reports", "រក្សាទុកក្នុងទូរសព្ទនេះ សម្រាប់របាយការណ៍បន្ទាប់របស់អ្នក"],
  thisReportOnly: ["Only for this report, as it is now", "សម្រាប់តែរបាយការណ៍នេះ ដូចដែលវាមាននៅពេលនេះ"],
  signAgain: [
    "The report was changed after it was checked. “Checked by” needs a new signature.",
    "របាយការណ៍ត្រូវបានកែបន្ទាប់ពីពិនិត្យរួច។ “ពិនិត្យដោយ” ត្រូវចុះហត្ថលេខាម្តងទៀត។",
  ],
  askChecker: ["Choose who checks the report", "ជ្រើសរើសអ្នកពិនិត្យ"],
  whoChecks: ["Who checks the report?", "តើអ្នកណាពិនិត្យរបាយការណ៍?"],
  onThisPhone: ["Signs on this phone", "ចុះហត្ថលេខាលើទូរសព្ទនេះ"],
  signsOwnPhone: ["Signs on their own phone", "ចុះហត្ថលេខាលើទូរសព្ទផ្ទាល់ខ្លួន"],
  teamNote: ["They get the report in Telegram and sign it on their own phone.", "គេនឹងទទួលរបាយការណ៍ក្នុង Telegram ហើយចុះហត្ថលេខាលើទូរសព្ទរបស់គេ។"],
  noTeam: ["Nobody else has opened the bot yet.", "មិនទាន់មានអ្នកផ្សេងបើក bot នេះទេ។"],
  sendTo: ["Send to", "ផ្ញើទៅ"],
  myChat: ["My chat", "ការជជែករបស់ខ្ញុំ"],
  otherChat: ["Another person or group", "អ្នកផ្សេង ឬក្រុមផ្សេង"],
  otherNote: ["You choose in Telegram after sending.", "អ្នកនឹងជ្រើសរើសក្នុង Telegram បន្ទាប់ពីផ្ញើ។"],
  goesTo: [(names) => `Will also be sent to ${names}`, (names) => `នឹងផ្ញើទៅ ${names} ផងដែរ`],
  signsFirst: [
    (name, groups) => (groups ? `First to ${name} to sign, then to ${groups}` : `Will be sent to ${name} to sign`),
    (name, groups) => (groups ? `ផ្ញើទៅ ${name} ចុះហត្ថលេខាជាមុន រួចផ្ញើទៅ ${groups}` : `នឹងផ្ញើទៅ ${name} ដើម្បីចុះហត្ថលេខា`),
  ],
  addGroup: ["Add the bot to a group", "បន្ថែម bot ទៅក្រុម"],
  paper: ["Paper", "ក្រដាស"],
  portrait: ["Portrait", "បញ្ឈរ"],
  landscape: ["Landscape", "ផ្តេក"],
  perPage: ["Photos per page", "រូបថតក្នុងមួយទំព័រ"],
  cover: ["Cover page", "ទំព័រក្រប"],
  coverPhoto: ["Photo on the cover", "រូបថតលើក្រប"],
  settings: ["More options", "ជម្រើសផ្សេងទៀត"],
  suffix: ["File name ending", "ផ្នែកចុងនៃឈ្មោះឯកសារ"],
  addLogo: ["Add a logo", "បន្ថែមឡូហ្គោ"],
  removeLogo: ["Remove this logo", "លុបឡូហ្គោនេះ"],
  confirmLogo: ["Remove this logo?", "លុបឡូហ្គោនេះមែនទេ?"],
  tooManyLogos: [(max) => `There is room for ${max} logos.`, (max) => `អាចដាក់ឡូហ្គោបានច្រើនបំផុត ${max}។`],
  stamp: ["Print date and place under photos", "បង្ហាញកាលបរិច្ឆេទ និងទីតាំងក្រោមរូបថត"],
  noStamp: ["This photo has no date or place saved.", "រូបថតនេះមិនមានកាលបរិច្ឆេទ ឬទីតាំងទេ។"],
  caption: ["Caption", "ការពិពណ៌នា"],
  phrases: ["Quick captions", "ឃ្លាប្រើញឹកញាប់"],
  progress: ["Progress", "វឌ្ឍនភាព"],
  view: ["View", "ទិដ្ឋភាព"],
  onSite: ["On site", "នៅការដ្ឋាន"],
  checks: ["Check", "ការពិនិត្យ"],
  ownPhrases: ["Your own", "ឃ្លារបស់អ្នក"],
  newPhrase: ["Add your own phrase", "បន្ថែមឃ្លារបស់អ្នក"],
  removePhrase: ["Remove this phrase", "លុបឃ្លានេះ"],
  pair: ["Before and after, with the next photo", "មុន និងក្រោយ ជាមួយរូបថតបន្ទាប់"],
  before: ["Before", "មុន"],
  after: ["After", "ក្រោយ"],
  subheading: ["Heading", "ចំណងជើងរង"],
  addHeading: ["Add a heading above", "បន្ថែមចំណងជើងរងខាងលើ"],
  moveHeading: ["Move heading", "ផ្លាស់ទីចំណងជើងរង"],
  removeHeading: ["Remove heading", "លុបចំណងជើងរង"],
  headingRemoved: ["Heading removed.", "បានលុបចំណងជើងរង។"],
  movePhoto: ["Move photo", "ផ្លាស់ទីរូបថត"],
  editPhoto: ["Edit photo", "កែរូបថត"],
  create: ["Create PDF", "បង្កើត PDF"],
  check: ["Check the PDF", "ពិនិត្យ PDF"],
  checkNote: ["Tap a page to make it larger.", "ចុចលើទំព័រដើម្បីពង្រីក។"],
  noPreview: [
    "The PDF is ready, but it cannot be shown here. You can still send it.",
    "PDF រួចរាល់ហើយ ប៉ុន្តែមិនអាចបង្ហាញនៅទីនេះបានទេ។ អ្នកនៅតែអាចផ្ញើបាន។",
  ],
  send: ["Send", "ផ្ញើ"],
  creating: ["Creating PDF…", "កំពុងបង្កើត PDF…"],
  sending: ["Sending…", "កំពុងផ្ញើ…"],
  sendingPercent: [(p) => `Sending… ${p}%`, (p) => `កំពុងផ្ញើ… ${p}%`],
  previous: ["Previous", "មុន"],
  next: ["Next", "បន្ទាប់"],
  replace: ["Replace", "ប្តូររូបថត"],
  remove: ["Remove", "លុបចេញ"],
  removed: ["Photo removed.", "បានលុបរូបថត។"],
  undo: ["Undo", "យកមកវិញ"],
  done: ["Done", "រួចរាល់"],
  sent: ["Report sent", "បានផ្ញើរបាយការណ៍"],
  sentNote: ["The PDF is in your chat with the bot.", "ឯកសារ PDF ស្ថិតនៅក្នុងការជជែករបស់អ្នកជាមួយ bot។"],
  sentGroups: [
    (names) => `The PDF is in your chat and in ${names}.`,
    (names) => `ឯកសារ PDF ស្ថិតនៅក្នុងការជជែករបស់អ្នក និងក្នុង ${names}។`,
  ],
  notPosted: [
    (names) => `It could not be posted in ${names}. Check that the bot may send files there.`,
    (names) => `មិនអាចផ្ញើទៅ ${names} បានទេ។ សូមពិនិត្យថា bot អាចផ្ញើឯកសារនៅទីនោះ។`,
  ],
  askedNote: [
    (name, groups) => `${name} got the report to sign. The signed PDF then goes to you${groups && ` and to ${groups}`}.`,
    (name, groups) => `${name} បានទទួលរបាយការណ៍ដើម្បីចុះហត្ថលេខា។ បន្ទាប់មក PDF ដែលមានហត្ថលេខានឹងផ្ញើទៅអ្នក${groups && ` និង ${groups}`}។`,
  ],
  share: ["Send to others", "ផ្ញើទៅអ្នកផ្សេង"],
  notShared: [
    "Telegram could not open the list of chats. You can still forward the PDF from your chat with the bot.",
    "Telegram មិនអាចបើកបញ្ជីការជជែកបានទេ។ អ្នកនៅតែអាចបញ្ជូនបន្ត PDF ពីការជជែករបស់អ្នកជាមួយ bot។",
  ],
  showReport: ["Show the report", "បង្ហាញរបាយការណ៍"],
  sentReport: ["Your report", "របាយការណ៍របស់អ្នក"],
  back: ["Back to chat", "ត្រឡប់ទៅការជជែក"],
  another: ["New report", "របាយការណ៍ថ្មី"],
  editReport: ["Edit this report", "កែរបាយការណ៍នេះ"],
  outside: ["Open this in Telegram", "សូមបើកក្នុង Telegram"],
  outsideNote: ["In the chat with the bot, tap Report next to the message box.", "ក្នុងការជជែកជាមួយ bot សូមចុច Report នៅជិតប្រអប់សារ។"],
  history: ["Sent reports", "របាយការណ៍ដែលបានផ្ញើ"],
  goBack: ["Back", "ត្រឡប់"],
  loading: ["Loading…", "កំពុងផ្ទុក…"],
  noHistory: ["No reports yet. Reports you send will appear here.", "មិនទាន់មានរបាយការណ៍ទេ។ របាយការណ៍ដែលអ្នកផ្ញើនឹងបង្ហាញនៅទីនេះ។"],
  search: ["Search", "ស្វែងរក"],
  searchFor: ["Title, project, number or date", "ចំណងជើង គម្រោង លេខ កាលបរិច្ឆេទ"],
  clearSearch: ["Clear search", "សម្អាតការស្វែងរក"],
  noMatch: [(words) => `No report matches “${words}”.`, (words) => `រកមិនឃើញរបាយការណ៍សម្រាប់ “${words}” ទេ។`],
  older: ["Older reports", "របាយការណ៍មុនៗ"],
  sendToMe: ["Send to my chat", "ផ្ញើទៅការជជែករបស់ខ្ញុំ"],
  editSent: ["Edit", "កែ"],
  copy: ["Copy as new", "ចម្លងជារបាយការណ៍ថ្មី"],
  resent: ["Sent to your chat.", "បានផ្ញើទៅការជជែករបស់អ្នក។"],
  didNotWork: ["That did not work. Check your internet and try again.", "មិនបានជោគជ័យទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចព្យាយាមម្តងទៀត។"],
  waitingFor: [(name) => `Waiting for ${name} to sign`, (name) => `រង់ចាំ ${name} ចុះហត្ថលេខា`],
  confirmReplace: ["Replace the report you are working on?", "ជំនួសរបាយការណ៍ដែលអ្នកកំពុងធ្វើមែនទេ?"],
  crop: ["Turn and crop", "បង្វិល និងច្រឹប"],
  turnLeft: ["Turn left", "បង្វិលឆ្វេង"],
  turnRight: ["Turn right", "បង្វិលស្តាំ"],
  original: ["Original", "រូបថតដើម"],
  draw: ["Draw", "គូរ"],
  addText: ["Add text", "បន្ថែមអក្សរ"],
  addPicture: ["Add a picture", "បន្ថែមរូបភាព"],
  drawUndo: ["Undo", "ថយក្រោយ"],
  drawClear: ["Clear", "សម្អាត"],
  tool: ["Tool", "ឧបករណ៍"],
  pen: ["Pen", "ប៊ិច"],
  arrow: ["Arrow", "ព្រួញ"],
  circle: ["Circle", "រង្វង់"],
  rectangle: ["Rectangle", "ចតុកោណ"],
  color: ["Colour", "ពណ៌"],
  red: ["Red", "ក្រហម"],
  yellow: ["Yellow", "លឿង"],
  blue: ["Blue", "ខៀវ"],
  checkAndSign: ["Check and sign", "ពិនិត្យ និងចុះហត្ថលេខា"],
  askedBy: [(name) => `${name} asks you to check and sign this report.`, (name) => `${name} សុំឱ្យអ្នកពិនិត្យ និងចុះហត្ថលេខាលើរបាយការណ៍នេះ។`],
  signIt: ["Sign", "ចុះហត្ថលេខា"],
  changeSignature: ["Change the signature", "ប្តូរហត្ថលេខា"],
  willGoTo: [(names) => `Will be sent to ${names}`, (names) => `នឹងផ្ញើទៅ ${names}`],
  requestGone: [
    "This report is already signed, or there is a newer one. Look in the chat.",
    "របាយការណ៍នេះបានចុះហត្ថលេខារួចហើយ ឬមានកំណែថ្មីជាងនេះ។ សូមមើលក្នុងការជជែក។",
  ],
  tryAgain: ["Try again", "ព្យាយាមម្តងទៀត"],
  signedTitle: ["Signed and sent", "បានចុះហត្ថលេខា និងផ្ញើ"],
  signedNote: [
    (names) => `The signed PDF is in your chat and went to ${names}.`,
    (names) => `PDF ដែលមានហត្ថលេខាស្ថិតនៅក្នុងការជជែករបស់អ្នក ហើយបានផ្ញើទៅ ${names}។`,
  ],
  privateTitle: ["For team members only", "សម្រាប់តែក្រុមការងារ"],
  privateNote: [
    "Send /start in the chat with this bot to ask for access. You will get a message when you are approved.",
    "សូមផ្ញើ /start នៅក្នុងការជជែកជាមួយ bot នេះ ដើម្បីស្នើសុំប្រើ។ អ្នកនឹងទទួលបានសារ ពេលត្រូវបានអនុម័ត។",
  ],
  projects: ["Saved projects", "គម្រោងដែលបានរក្សាទុក"],
  projectsNote: [
    "Tap a project to fill in its name, logos, location and groups. Everyone who can use this bot sees this list.",
    "ចុចលើគម្រោងមួយ ដើម្បីបំពេញឈ្មោះ ឡូហ្គោ ទីតាំង និងក្រុម។ អ្នកទាំងអស់ដែលអាចប្រើ bot នេះឃើញបញ្ជីនេះ។",
  ],
  nameFirst: ["To save a project, first type its name in the report.", "ដើម្បីរក្សាទុកគម្រោង សូមបញ្ចូលឈ្មោះគម្រោងក្នុងរបាយការណ៍ជាមុនសិន។"],
  noProjects: ["No saved projects yet.", "មិនទាន់មានគម្រោងដែលបានរក្សាទុកទេ។"],
  saveProject: [(name) => `Save “${name}”`, (name) => `រក្សាទុក “${name}”`],
  updateProject: [(name) => `Save changes to “${name}”`, (name) => `រក្សាទុកការកែប្រែ “${name}”`],
  projectSaved: [(name) => `“${name}” is saved.`, (name) => `បានរក្សាទុក “${name}”។`],
  projectRemoved: [(name) => `“${name}” is no longer in the list.`, (name) => `បានលុប “${name}” ចេញពីបញ្ជី។`],
  projectTaken: [
    "Someone else saved this project. Only they or the bot's owner can change it.",
    "អ្នកផ្សេងបានរក្សាទុកគម្រោងនេះ។ មានតែគាត់ ឬម្ចាស់ bot ទេដែលអាចកែវាបាន។",
  ],
  projectUsed: ["Check the name, logos, location and groups.", "សូមពិនិត្យឈ្មោះ ឡូហ្គោ ទីតាំង និងក្រុម។"],
  confirmProject: [(name) => `Remove “${name}” from the saved projects?`, (name) => `លុប “${name}” ចេញពីគម្រោងដែលបានរក្សាទុកមែនទេ?`],
  members: ["Members", "សមាជិក"],
  membersNote: [
    "Only you and the people below can use this bot. When someone new presses Start, the bot asks you in the chat.",
    "មានតែអ្នក និងអ្នកខាងក្រោមប៉ុណ្ណោះ ដែលអាចប្រើ bot នេះបាន។ ពេលមានអ្នកថ្មីចុច Start bot នឹងសួរអ្នកនៅក្នុងការជជែក។",
  ],
  who: ["Username or ID", "ឈ្មោះ ឬលេខ ID"],
  addMember: ["Add", "បន្ថែម"],
  noMembers: ["No members yet.", "មិនទាន់មានសមាជិកទេ។"],
  notOpened: ["Has not opened the bot yet", "មិនទាន់បានបើក bot ទេ"],
  memberAdded: [
    (bot) => `Added. Ask them to open @${bot} and press Start.`,
    (bot) => `បានបន្ថែម។ សូមប្រាប់គេឱ្យបើក @${bot} រួចចុច Start។`,
  ],
  memberRemoved: [(name) => `${name} can no longer use the bot.`, (name) => `${name} មិនអាចប្រើ bot នេះទៀតទេ។`],
  confirmRemove: [(name) => `Remove ${name}?`, (name) => `ដក ${name} ចេញមែនទេ?`],
  whoInvalid: [
    "Type a username such as @dara_sok, or a number ID. Phone numbers do not work.",
    "សូមបញ្ចូលឈ្មោះអ្នកប្រើ ដូចជា @dara_sok ឬលេខសម្គាល់។ លេខទូរសព្ទមិនអាចប្រើបានទេ។",
  ],
  whoKnown: ["This person is already in the list.", "អ្នកនេះមាននៅក្នុងបញ្ជីរួចហើយ។"],
  confirmClear: ["Clear the title, the summary and all photos?", "សម្អាតចំណងជើង សេចក្តីសង្ខេប និងរូបថតទាំងអស់មែនទេ?"],
  adding: [(i, n) => `Adding photo ${i} of ${n}…`, (i, n) => `កំពុងបន្ថែមរូបថត ${i}/${n}…`],
  // Problems
  needTitle: ["Enter a report title.", "សូមបញ្ចូលចំណងជើងរបាយការណ៍។"],
  needPhoto: ["Add at least one photo.", "សូមបន្ថែមរូបថតយ៉ាងហោចណាស់មួយ។"],
  badPhotos: [
    (n) => `${n === 1 ? "One photo" : `${n} photos`} could not be opened. Try a JPG or PNG.`,
    (n) => `រូបថត ${n} មិនអាចបើកបានទេ។ សូមប្រើ JPG ឬ PNG។`,
  ],
  tooMany: [
    (max) => `A report holds up to ${max} photos, so the rest were left out.`,
    (max) => `របាយការណ៍មួយអាចមានរូបថតច្រើនបំផុត ${max}។ រូបថតដែលលើសមិនត្រូវបានបន្ថែមទេ។`,
  ],
  noLocation: [
    "Your location is not available. Turn on location on your phone, allow it for this bot in Telegram, then try again.",
    "មិនអាចរកទីតាំងរបស់អ្នកបានទេ។ សូមបើកទីតាំងក្នុងទូរសព្ទ អនុញ្ញាតឱ្យ bot នេះប្រើក្នុង Telegram រួចព្យាយាមម្តងទៀត។",
  ],
  offline: ["No connection. Check your internet and try again.", "គ្មានអ៊ីនធឺណិត។ សូមពិនិត្យ រួចព្យាយាមម្តងទៀត។"],
  notMade: ["The PDF could not be made. Try again.", "មិនអាចបង្កើត PDF បានទេ។ សូមព្យាយាមម្តងទៀត។"],
  failed: ["The report could not be sent. Try again.", "មិនអាចផ្ញើរបាយការណ៍បានទេ។ សូមព្យាយាមម្តងទៀត។"],
  error401: ["Your session has expired. Close this and open it again from the chat.", "វគ្គបានផុតកំណត់។ សូមបិទ រួចបើកម្តងទៀតពីការជជែក។"],
  error410: ["You are no longer in one of the groups. Choose again.", "មានក្រុមមួយដែលអ្នកមិននៅទៀតទេ។ សូមជ្រើសរើសម្តងទៀត។"],
  numberUsed: [
    (old, next) => `Report no. ${old} is already used, so it is now ${next}. Tap Create PDF again.`,
    (old, next) => `លេខ ${old} ត្រូវបានប្រើរួចហើយ ដូច្នេះប្តូរទៅ ${next}។ សូមចុច បង្កើត PDF ម្តងទៀត។`,
  ],
  groupGone: [
    (names) => `Not available any more: ${names}. The report will not be sent there.`,
    (names) => `លែងមានហើយ៖ ${names}។ របាយការណ៍នឹងមិនផ្ញើទៅទីនោះទេ។`,
  ],
  error413: ["The report is too large. Use fewer photos.", "របាយការណ៍ធំពេក។ សូមកាត់បន្ថយចំនួនរូបថត។"],
  error424: [
    "The bot cannot reach the person who signs. Ask them to press Start in the bot, or choose someone else.",
    "bot មិនអាចទាក់ទងអ្នកដែលត្រូវចុះហត្ថលេខាបានទេ។ សូមប្រាប់គេឱ្យចុច Start ក្នុង bot ឬជ្រើសរើសអ្នកផ្សេង។",
  ],
  error502: ["Telegram did not accept the report. Send /start to the bot, then try again.", "Telegram មិនបានទទួលរបាយការណ៍ទេ។ សូមផ្ញើ /start ទៅ bot រួចព្យាយាមម្តងទៀត។"],
  error503: ["The bot is not set up yet.", "bot មិនទាន់រៀបចំរួចរាល់ទេ។"],
  // PDF
  digits: [(n) => String(n), khmerDigits],
  contents: ["Contents", "មាតិកា"],
  signHere: ["Signature and date", "ហត្ថលេខា និងកាលបរិច្ឆេទ"],
  signed: [(time) => `Signed ${time}`, (time) => `បានចុះហត្ថលេខា ${time}`],
  continued: [(heading) => `${heading} (continued)`, (heading) => `${heading} (ត)`],
  reportNumber: [(n) => `No. ${n}`, (n) => `លេខ ${n}`],
  photoNumber: [(n) => `Photo ${n}`, (n) => `រូបថតទី${khmerDigits(n)}`],
  pageNumber: [(i, n) => `Page ${i} of ${n}`, (i, n) => `ទំព័រទី${khmerDigits(i)} នៃ ${khmerDigits(n)}`],
  preparedBy: [(name) => `Prepared by ${name}`, (name) => `រៀបចំដោយ ${name}`],
  longDate: [
    (y, m, d) => new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    (y, m, d) => `ថ្ងៃទី${khmerDigits(d)} ខែ${KHMER_MONTHS[m - 1]} ឆ្នាំ${khmerDigits(y)}`,
  ],
};

export const hasText = (key) => key in STRINGS;

// The words in one language, for a report that may have another one than the app.
export const translator = (lang) => (key, ...args) => {
  const text = STRINGS[key][lang === "km" ? 1 : 0];
  return typeof text === "function" ? text(...args) : text;
};

let language = "en"; // or "km"
export const getLanguage = () => language;
export const t = (key, ...args) => translator(language)(key, ...args);

export function setText(el, key, ...args) {
  el.textContent = t(key, ...args);
}

// Fills in every element under root that names its text in the HTML.
export function translate(root) {
  for (const el of root.querySelectorAll("[data-t]")) setText(el, el.dataset.t);
  for (const el of root.querySelectorAll("[data-placeholder]")) el.placeholder = t(el.dataset.placeholder);
  for (const el of root.querySelectorAll("[data-label]")) {
    el.setAttribute("aria-label", t(el.dataset.label));
    if (el.matches("button, input")) el.title = t(el.dataset.label); // a computer shows it under the mouse
  }
}

export function setLanguage(value) {
  language = value === "km" ? "km" : "en";
  document.documentElement.lang = language;
  translate(document);
}
