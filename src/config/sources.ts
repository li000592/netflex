export interface VideoSource {
  id: string;
  name: string;
  url: string;
  category: 'anime' | 'netflix' | 'speed' | 'general' | 'huakai';
  priority: number;
}

/** Map a source id or a known source URL to a configured source id. Unknown URLs return null. */
export function resolveSourceId(sourceIdOrUrl?: string | null): string | null {
  if (!sourceIdOrUrl) return null;
  const raw = String(sourceIdOrUrl).trim();
  if (!raw) return null;
  const byId = VIDEO_SOURCES.find((source) => source.id === raw);
  if (byId) return byId.id;
  try {
    const given = new URL(raw);
    const byUrl = VIDEO_SOURCES.find((source) => {
      const known = new URL(source.url);
      return (
        known.hostname.toLowerCase() === given.hostname.toLowerCase() &&
        known.pathname === given.pathname
      );
    });
    return byUrl?.id ?? null;
  } catch {
    return null;
  }
}

export const VIDEO_SOURCES: VideoSource[] = [
  // 🌸 动漫专线
  { id: 'girigiri', name: 'GiriGiri (4K新番)', url: 'https://m3u8.girigirilove.com/api.php/provide/vod', category: 'anime', priority: 1 },
  { id: 'modu_dm', name: '魔都动漫', url: 'https://www.mdzyapi.com/api.php/provide/vod', category: 'anime', priority: 2 },
  { id: 'uku88', name: 'U酷88', url: 'https://api.ukuapi88.com/api.php/provide/vod', category: 'anime', priority: 3 },
  { id: 'yinghua', name: '樱花动漫', url: 'https://m3u8.apiyhzy.com/api.php/provide/vod', category: 'anime', priority: 4 },
  
  // 🌺 花开专区 (独立专属分类，不混入其他类别)
  { id: '155zy', name: '155动漫', url: 'https://155api.com/api.php/provide/vod', category: 'huakai', priority: 1 },
  { id: 'didi', name: '滴滴资源', url: 'https://api.ddapi.cc/api.php/provide/vod', category: 'huakai', priority: 2 },
  { id: 'yutu', name: '玉兔资源', url: 'https://apiyutu.com/api.php/provide/vod', category: 'huakai', priority: 3 },
  { id: 'lebo', name: '乐播资源', url: 'https://lbapi9.com/api.php/provide/vod', category: 'huakai', priority: 4 },

  // 🔴 奈飞与海外专区
  { id: 'ikun', name: '奈飞海外(ikun)', url: 'https://ikunzyapi.com/api.php/provide/vod', category: 'netflix', priority: 1 },
  { id: 'modu_wai', name: '奈飞外剧(魔都)', url: 'https://caiji.moduapi.cc/api.php/provide/vod', category: 'netflix', priority: 2 },
  { id: 'dytt', name: '电影天堂', url: 'http://caiji.dyttzyapi.com/api.php/provide/vod', category: 'netflix', priority: 3 },
  { id: 'zy1080', name: '优质1080P', url: 'https://api.1080zyku.com/inc/apijson.php', category: 'netflix', priority: 4 },
  
  // ⚡ 极速切片秒播源
  { id: 'tianya', name: '天涯资源', url: 'https://tyyszy.com/api.php/provide/vod', category: 'speed', priority: 1 },
  { id: 'haohua', name: '豪华资源', url: 'https://hhzyapi.com/api.php/provide/vod', category: 'speed', priority: 2 },
  { id: 'jisu', name: '极速资源', url: 'https://jszyapi.com/api.php/provide/vod', category: 'speed', priority: 3 },
  { id: 'guangsu', name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod', category: 'speed', priority: 4 },
  { id: 'hongniu', name: '红牛资源', url: 'https://www.hongniuzy2.com/api.php/provide/vod', category: 'speed', priority: 5 },
  { id: 'wujin', name: '无尽资源', url: 'https://api.wujinapi.me/api.php/provide/vod', category: 'speed', priority: 6 },
  { id: 'subo', name: '速播资源', url: 'https://subocaiji.com/api.php/provide/vod', category: 'speed', priority: 7 },

  // 🎬 超全经典大厂全库
  { id: 'liangzi', name: '量子大厂', url: 'https://cj.lziapi.com/api.php/provide/vod', category: 'general', priority: 1 },
  { id: 'feifan', name: '非凡资源', url: 'https://cj.ffzyapi.com/api.php/provide/vod', category: 'general', priority: 2 },
  { id: 'baofeng', name: '暴风资源', url: 'https://bfzyapi.com/api.php/provide/vod', category: 'general', priority: 3 },
  { id: 'baidu', name: '百度资源', url: 'https://api.apibdzy.com/api.php/provide/vod', category: 'general', priority: 4 },
  { id: 'wolong', name: '卧龙资源', url: 'https://collect.wolongzyw.com/api.php/provide/vod', category: 'general', priority: 5 },
  { id: 'huya', name: '虎牙资源', url: 'https://www.huyaapi.com/api.php/provide/vod', category: 'general', priority: 6 },
  { id: 'jinying', name: '金鹰资源', url: 'https://jyzyapi.com/api.php/provide/vod', category: 'general', priority: 7 },
  { id: 'zuid', name: '最大资源', url: 'https://api.zuidapi.com/api.php/provide/vod', category: 'general', priority: 8 },
  { id: 'suoni', name: '索尼资源', url: 'https://suoniapi.com/api.php/provide/vod', category: 'general', priority: 9 },
  { id: 'shandian', name: '闪电资源', url: 'https://sdzyapi.com/api.php/provide/vod', category: 'general', priority: 10 },
  { id: 'zy360', name: '360资源', url: 'https://360zy.com/api.php/provide/vod', category: 'general', priority: 11 },
  { id: 'maoyan', name: '猫眼资源', url: 'https://api.maoyanapi.top/api.php/provide/vod', category: 'general', priority: 12 },
  { id: 'yaya', name: '丫丫资源', url: 'https://cj.yayazy.net/api.php/provide/vod', category: 'general', priority: 13 }
];
