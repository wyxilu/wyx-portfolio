const page = (number) => `assets/projects/${number}.jpg`;
const imageSizes = {
  36:[1920,1083], 44:[1921,1081], 47:[1922,1080], 48:[1922,1080],
  49:[1921,1069], 50:[1922,1080], 51:[1921,1080], 52:[1922,1080]
};

function project(id, title, english, introduction, year, first, last, indexName = title) {
  return {
    id,title,english,introduction,year,indexName,
    images:Array.from({length:last-first+1},(_,i) => {
      const number = first+i;
      const [width,height] = imageSizes[number] ?? [1920,1080];
      return {width,height,
        url:first === 5 ? `assets/sunshower/${String(number).padStart(2,'0')}.jpg` : page(number),
        alt:`${title}，作品集第 ${number} 页`};
    })
  };
}

export const categories = [
  {
    id:'ip', title:'IP Design¹', label:'IP设计', theme:'#fff05c', cover:'assets/sunshower/04.jpg',
    piece:[44,116,230,208], entries:[[532,321,195,39]], codes:[],
    projects:[project('sunshower','太阳雨·情感陪伴IP设计','Sunshower: Emotional Companion IP Design',
      '晴禾（Lumi）代表鼓励，云汐（Mist）代表倾听。「太阳雨」把两种陪伴方式转化为角色的轮廓、配色和表情，让同一套角色在不同情绪场景中依然容易辨认。','2025',5,13)]
  },
  {
    id:'culture', title:'Cultural Design²', label:'文创设计', theme:'#f7bce8', cover:page(14),
    piece:[51,100,188,256], entries:[[438,276,251,41],[438,318,301,40]],
    codes:[
      {box:[470,31,51,51], name:'酉水土韵展示视频'},
      {box:[605,31,51,51], name:'国博藏珍展示视频'},
      ...[470,537,604,672].map((x,i)=>({box:[x,96,52,52],name:`酉水土韵 AR 体验码 ${i+1}`}))
    ],
    projects:[
      project('earth-charm','酉水土韵·数藏丰年','Earth Charm: AR Cultural Tourism Design',
        '从福建山海、土楼和非遗技艺出发，项目把地域资料转化为可探索的 AR 文旅体验。App 负责组织体验路径，海报、AR 模型与文创延展则用同一套地域符号连接线上内容和线下场景。','',23,30,
        '酉水土韵·数藏丰年：AR文旅设计'),
      project('museum-relics','国博藏珍·霓裳旖梦','Chinese Museum Cultural and Creative Design',
        '以中国国家博物馆馆藏为线索，项目从唐、宋、明服饰形制、纹样及器物中提取视觉元素，将它们转化为海报、邮票、书签和明信片。图案在不同尺寸下重新组织，保留文物的时代特征。','',15,22,
        '国博藏珍·霓裳旖梦：中国博物馆文创设计')
    ]
  },
  {
    id:'ui', title:'UI Design¹', label:'UI/UX设计', theme:'#81d0ff', cover:page(31),
    piece:[62,91,232,260], entries:[[561,321,163,39]], codes:[{box:[628,31,51,51],name:'牙牙伴护展示视频'}],
    projects:[project('dental-care','萌牙守护 Dental Care','Dental Care',
      '「萌牙守护」把日常口腔护理拆解为可理解、可重复的小任务，用角色陪伴和游戏反馈建立习惯。小程序串起健康记录与服务入口，手表端延续关键提醒。','',32,39,'牙牙伴护UI产品设计')]
  },
  {
    id:'brand', title:'Brand Design²', label:'品牌设计', theme:'#ffad8c', cover:page(40),
    piece:[74,98,229,245], entries:[[504,273,177,42],[504,319,231,42]],
    codes:[{box:[494,30,52,52],name:'云龛展示视频'},{box:[600,30,52,52],name:'六地薪火展示视频'}],
    projects:[
      project('yun-kan','云龛·香薰品牌设计','Yunkan – Aromatherapy Brand Design',
        '「云龛」从敦煌石窟、佛塔和层叠建筑中提取轮廓，以体块、材质及留白转译为空间感。香器与包装沿用同一套形态规则，把传统建筑意象带入日常用香。','',41,46),
      project('red-charm','六地薪火·红韵凝章','Six Lands of Flames, Red Charm in Verse',
        '以辽宁六地的红色史实为线索，项目用白底红线的版画与剪纸语言组织地标、人物和地域符号。插画、海报与茶礼包装保留各地识别元素，同时形成可并置阅读的系列。','2025',47,52,
        '六地薪火·红韵凝章：品牌设计')
    ]
  }
];
for (const category of categories) {
  for (const item of category.projects) Object.assign(item,{theme:category.theme,category:category.label,categoryId:category.id});
}
export const projects = new Map(categories.flatMap((category) => category.projects.map((item) => [item.id,item])));

// Editorial interpretations of where AI can support each design workflow.
const designNotes = {
  sunshower: {
    summary:'Two character identities translate emotional support into a visual system for different moods.',
    steps:['根据情绪关键词生成表情与姿态草案','人工统一轮廓、配色和角色识别特征','按场景检查角色的一致性与可读性']
  },
  'earth-charm': {
    summary:'Regional research becomes an AR experience spanning an app, posters and cultural products.',
    steps:['整理地域资料并生成场景草图','人工核对地貌、建筑及民俗细节','用原型验证 App 到 AR 的体验路径']
  },
  'museum-relics': {
    summary:'Dress and artefact references are adapted into a family of museum graphics and stationery.',
    steps:['以馆藏资料约束纹样探索','人工对照史料，校核时代与器形','依媒介尺寸重排并检查印刷细节']
  },
  'dental-care': {
    summary:'A character-led mini program and watch companion turn oral care into repeatable tasks.',
    steps:['用 AI 辅助梳理任务和界面状态','人工确定交互层级与反馈文案','用代码原型核对小程序与手表的任务衔接']
  },
  'yun-kan': {
    summary:'Architectural silhouettes inform a shared form language across incense objects and packaging.',
    steps:['围绕石窟轮廓探索形态与材质','人工收敛体块比例与包装结构','以香器、内衬和外盒验证系列统一性']
  },
  'red-charm': {
    summary:'A restrained red-line visual system connects six local histories across illustration and packaging.',
    steps:['从史料建立各地人物与地标清单','用生成草案探索构图，人工控制红线风格','逐张核对地域符号与系列版式']
  }
};
for (const [id, note] of Object.entries(designNotes)) projects.get(id).designNote = note;

for (const [id,width,height] of [
  ['earth-charm',1280,504],
  ['museum-relics',1280,554],
  ['dental-care',1280,720],
  ['yun-kan',854,480],
  ['red-charm',1280,720]
]) {
  const base = `assets/project-videos/${id}`;
  projects.get(id).video = {
    url:`${base}.mp4`, poster:`${base}.jpg`, width, height
  };
}
