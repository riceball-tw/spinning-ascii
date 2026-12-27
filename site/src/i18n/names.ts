// The names and notes that data.ts gives in English, in the other languages. In code they stay as they are, because that is what the tag takes.
// What is missing here is shown in English, so a new figure can go on the site before it has a name in every language.
import { defaultLang, type LanguageKey } from './ui'
import { useTranslations } from './utils'

const zhTw: Record<string, string> = {
  // figures
  tree: '聖誕樹', donut: '甜甜圈', planet: '行星', heart: '愛心', helix: '雙螺旋', 'arcade machine': '大型電玩機台', astronaut: '太空人', 'black hole': '黑洞', bonsai: '盆栽', boombox: '手提音響',
  burger: '漢堡', cactus: '仙人掌', cake: '蛋糕', camera: '相機', 'camper van': '露營車', campfire: '營火', carousel: '旋轉木馬', cassette: '錄音帶', castle: '城堡', cat: '貓', 'coffee machine': '咖啡機', coin: '金幣',
  computer: '電腦', diamond: '鑽石', dice: '骰子', dinosaur: '恐龍', 'disco ball': '迪斯可球', envelope: '信封', 'floppy disk': '磁碟片', ghost: '幽靈', gift: '禮物', gramophone: '留聲機', guitar: '吉他', 'gumball machine': '糖果機',
  'handheld game': '掌上遊戲機', 'hot air balloon': '熱氣球', hourglass: '沙漏', 'ice cream': '冰淇淋', joystick: '搖桿', jukebox: '點唱機', key: '鑰匙', 'light bulb': '燈泡', 'magic lamp': '神燈', mushroom: '蘑菇', padlock: '掛鎖',
  'pirate ship': '海盜船', popcorn: '爆米花', projector: '放映機', pumpkin: '南瓜', ramen: '拉麵', robot: '機器人', rocket: '火箭', 'rubber duck': '黃色小鴨', satellite: '人造衛星', server: '伺服器', skull: '骷髏頭', 'snow globe': '雪花球',
  snowman: '雪人', 'steam train': '蒸汽火車', submarine: '潛水艇', sword: '劍', telephone: '電話', television: '電視機', tornado: '龍捲風', 'treasure chest': '寶箱', trophy: '獎盃', typewriter: '打字機', ufo: '幽浮', volcano: '火山',
  // figures made with one prompt
  lighthouse: '燈塔', whale: '鯨魚', anchor: '船錨', sailboat: '帆船', fish: '魚',
  // and the first two of the editor
  mug: '馬克杯', 'desk lamp': '檯燈',
  // their groups
  'Old machines': '老機器', 'Useful on a page': '網頁上好用', 'Food and good company': '吃喝與陪伴', 'A night out': '夜晚出門玩', 'Seasons and days': '四季與節日', 'Adventure': '冒險', 'Far away': '遠方', 'And more': '還有這些',
  // what they are good for
  'Security, privacy.': '資安、隱私。', 'Sign in.': '登入。', 'Tips, ideas.': '小技巧、點子。', 'Contact, newsletter.': '聯絡、電子報。', 'Loading, coming soon.': '載入中、即將推出。', 'Hosting, status.': '主機、服務狀態。', 'No connection.': '沒有連線。',
  'Winners, awards.': '得獎者、獎項。', 'Prices, rewards.': '價格、回饋。', 'Debugging.': '除錯。', 'Page not found.': '找不到頁面。', 'Rewards, a sale.': '獎勵、特賣。', 'Birthdays, launch day.': '生日、上線日。', 'Ask an AI, wish lists.': '問 AI、願望清單。',
  'Travel, road maps.': '旅行、開發藍圖。', 'Videos, demos.': '影片、示範。', 'Something broke.': '有東西壞了。',
  // the notes on the figures made with one prompt
  'Its own colours.': '用它自己的顏色。', 'In the hero: the colour of the button, slowly.': '主視覺區：與按鈕同色，慢慢轉。', 'In the footer: the colour of the text, holding still.': '頁尾：與文字同色，靜止不動。',
  'In the accent colour.': '用網站的主色。', 'The same colour on a dark blue box, turning the other way.': '同樣的顏色，放在深藍色方塊上，反方向轉。',
  // the themes and the letters of the settings
  spruce: '雲杉', coal: '煤黑', cobalt: '鈷藍', tomato: '番茄', rose: '玫瑰', paper: '白紙', all: '全部', classic: '經典', lines: '線條',
  red: '紅', amber: '琥珀', green: '綠', blue: '藍', pink: '粉紅',
}
const NAMES: Partial<Record<LanguageKey, Record<string, string>>> = { 'zh-tw': zhTw }

export const useNames = (lang: LanguageKey) => (name: string) => NAMES[lang]?.[name] ?? name
/** What a screen reader says for a figure. In English the tag says it by itself. */
export const labelIn = (lang: LanguageKey, name: string) => lang === defaultLang ? undefined : useTranslations(lang)('figure.label', { name: useNames(lang)(name) })
