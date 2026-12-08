const CDN_HOST = "libtv-res.liblib.art";
const MEDIA_LIST = document.querySelector("#media-list");
const STATUS = document.querySelector("#status");
const PAGE_TITLE = document.querySelector("#page-title");

function collectLibTvResources() {
  const groups = new Map();
  for (const entry of performance.getEntriesByType("resource")) {
    let address;
    try { address = new URL(entry.name); } catch { continue; }
    if (address.hostname !== "libtv-res.liblib.art") continue;
    const path = address.pathname;
    const segment = path.match(/^(.*)\/([^/]+)\/seg\d+\.ts$/i);
    const variant = path.match(/^(.*)\/([^/]+)\/index\.m3u8$/i);
    const master = path.match(/^(.*)\/master\.m3u8$/i);
    const root = segment?.[1] || variant?.[1] || master?.[1];
    if (!root) continue;
    const key = address.origin + root;
    const group = groups.get(key) || { masterUrl: `${key}/master.m3u8`, variants: [], segments: 0 };
    if (segment) group.segments += 1;
    if (segment || variant) {
      const name = (segment || variant)[2];
      const url = `${key}/${name}/index.m3u8`;
      if (!group.variants.some((item) => item.url === url)) group.variants.push({ url, name });
    }
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => right.segments - left.segments);
}

function parseMasterPlaylist(playlist, masterUrl) {
  const lines = playlist.split(/\r?\n/).map((line) => line.trim());
  const audioGroups = new Map();
  const variants = [];
  for (const line of lines) {
    if (!line.startsWith("#EXT-X-MEDIA:") || !/TYPE=AUDIO/.test(line)) continue;
    const group = line.match(/GROUP-ID="([^"]+)"/);
    const uri = line.match(/URI="([^"]+)"/);
    if (group && uri) audioGroups.set(group[1], new URL(uri[1], masterUrl).href);
  }
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (!lines[index].startsWith("#EXT-X-STREAM-INF:")) continue;
    const address = lines[index + 1];
    if (!address || address.startsWith("#")) continue;
    const resolution = lines[index].match(/RESOLUTION=(\d+)x(\d+)/i);
    const audioGroup = lines[index].match(/AUDIO="([^"]+)"/);
    const url = new URL(address, masterUrl);
    if (url.hostname !== CDN_HOST) continue;
    const audioUrl = audioGroup && audioGroups.get(audioGroup[1]);
    variants.push({ url: url.href, name: resolution ? `${resolution[2]}p` : url.pathname.split("/").at(-2),
      ...(audioUrl && new URL(audioUrl).hostname === CDN_HOST ? { audioUrl } : {}) });
  }
  return variants;
}

async function loadVariants(group) {
  try {
    const response = await fetch(group.masterUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const variants = parseMasterPlaylist(await response.text(), group.masterUrl);
    return variants.length ? variants : group.variants;
  } catch {
    return group.variants;
  }
}

function createVariantRow(variant, groupNumber) {
  const row = document.createElement("section");
  row.className = "media-row";
  const details = document.createElement("div");
  details.className = "media-details";
  const title = document.createElement("div");
  title.className = "media-kind";
  title.textContent = `视频 ${groupNumber} · ${variant.name === "original" ? "原画质" : variant.name}`;
  const address = document.createElement("div");
  address.className = "media-url";
  address.textContent = variant.url;
  details.append(title, address);
  const button = document.createElement("button");
  button.textContent = "下载 MP4";
  button.addEventListener("click", async () => {
    button.disabled = true;
    STATUS.textContent = "正在下载并合并音视频，请保持此窗口打开…";
    try {
      const result = await chrome.runtime.sendNativeMessage("com.codex.media_merge", {
        streamUrl: variant.url,
        ...(variant.audioUrl ? { audioUrl: variant.audioUrl } : {})
      });
      if (!result?.ok) throw new Error(result?.error || "本地程序未返回结果");
      STATUS.textContent = `已保存：${result.path}`;
    } catch (error) {
      STATUS.textContent = `下载失败：${error.message}`;
    } finally {
      button.disabled = false;
    }
  });
  row.append(details, button);
  return row;
}

async function showLibTvVideos() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || new URL(tab.url).hostname !== "www.liblib.tv") {
      STATUS.textContent = "请先打开 LibTV 的作品播放页。";
      return;
    }
    PAGE_TITLE.textContent = tab.title || "LibTV 作品";
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: collectLibTvResources
    });
    const groups = result.result || [];
    if (!groups.length) {
      STATUS.textContent = "尚未发现视频流。请播放几秒钟后重新打开插件。";
      return;
    }
    let count = 0;
    for (const [index, group] of groups.entries()) {
      for (const variant of await loadVariants(group)) {
        MEDIA_LIST.append(createVariantRow(variant, index + 1));
        count += 1;
      }
    }
    STATUS.textContent = count ? `找到 ${groups.length} 组视频、${count} 个画质；视频 1 通常是正在播放的作品。` : "未能读取播放列表，请播放几秒后重试。";
  } catch (error) {
    STATUS.textContent = `读取失败：${error.message}`;
  }
}

showLibTvVideos();

