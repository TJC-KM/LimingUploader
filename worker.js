// ========================================
// 設定區：修改這裡來調整基本設定
// ========================================

// 允許存取的前端網址（你的 GitHub Pages 網址）
const ALLOWED_ORIGIN = 'https://tjc-km.github.io';

// 刪除區資料夾 ID（移至此資料夾視為刪除）
const TRASH_FOLDER_ID = '1WySxHQ_iHr0wuBHdc7laT_N2CNfH3iCm';

// 類別設定 Google Sheet ID
const SHEET_ID = '1xuSBVb1bonQldMgaOZfhu4T2knqt91AJjTzG-YqoBn4';

// LINE 排程 Sheet ID
const SCHEDULE_SHEET_ID = '1oNBqAG8F041o9ts-7pIsJCt9dLyIyWhhEX6bxUVOV9k';

// 排公告頁（line.html）認人用的 LINE Login channel ID（LIFF ID「-」前面那串數字，不是機敏值）
// 要和官方帳號「黎明教會」在同一個 provider，不然同一個人的 userId 會不一樣，名單對不到
// 空白＝還沒設定：排公告和發送對象名單一律不開放
const LINE_LOGIN_CHANNEL_ID = '';

// 安排表來源資料夾（xlsx 原始檔，民國年命名）
const SCHEDULE_SOURCE_FOLDER_ID = '1dCj76vGVwzOLnzUg2gPpbCne5HSxz7N1';

// 安排表輸出資料夾（產生 Google Sheet，西元年命名）
const SCHEDULE_OUTPUT_FOLDER_ID = '1gCCmXEbRLQMgZsUvhk5y7K3rTtKSTCdM';

// 小幫手的 LINE 排程 Sheet（小幫手帳號發送，與主排程分開）：每月自動轉檔的結果通知寫在這裡
const SCHEDULE_HELPER_SHEET_ID = '1F7fP03oexK4lrerV-hRHM1ooKirwZnuguCerGK6jogo';

// 每月自動轉檔「下個月」安排表的排程；Cloudflare 的 Cron Trigger 必須設成一模一樣的字串
// 每月 20、25 號 UTC 00:00 = 台灣 08:00；25 號只補做 20 號沒成功的
const MONTHLY_CONVERT_CRON = '0 0 20,25 * *';

// 圖庫頁網址：分享短連結 /s/<資料夾 ID> 打開後轉到這裡
const GALLERY_PAGE_URL = 'https://tjc-km.github.io/LimingUploader/gallery.html';

// 分享短連結在 LINE 預覽卡片上，相簿名稱下面的那行說明（照片會陸續增加，所以不放張數）
const SHARE_DESCRIPTION = '黎明寶庫・到如今耶和華都幫助我們。歡迎上傳聚會、團契的照片與檔案。';

// 年度活動規劃（planner.html）的試算表「黎明教會行事曆」，資料在「活動」分頁
const PLANNER_SHEET_ID = '1k6PYM8xtnwSIxP20bTmI2hhEEVPlb2XI8M7IjzY26ws';

// 年度活動規劃：前端用的代碼 → 試算表「團契」欄的文字（要和試算表的下拉選單一致）
const PLAN_GROUPS = {
  youth: '社青團契',
  core: '中堅團契',
  caleb: '迦勒團契',
  family: '全家信主團契',
  choir: '成人詩班',
  mission: '宣道股',
  edu: '教育股',
  church: '其他活動',
};
// 改過名的團契：試算表裡還是舊名稱的列也認得
const PLAN_GROUP_OLD_NAMES = { '教會與中區': 'church' };
// 這些的「誰會參加」沒填時當「全教會」，其他當「自己」
const PLAN_CHURCH_WIDE = ['church', 'mission', 'edu'];
// 「誰會參加」欄：自己／家屬／全教會／幾位同靈支援，或填團契名稱（其他活動只有那個團契的人參加時用）
const PLAN_AUDIENCE = { self: '自己', family: '家屬', all: '全教會', few: '幾位同靈支援' };
const PLAN_DISTRICT_GROUPS = ['youth', 'core', 'caleb'];
// 「幾位同靈支援」只有這些可以選
const PLAN_FEW_GROUPS = ['church'];

// ========================================
// CORS 設定：讓瀏覽器允許跨網域請求
// 每次請求都會帶上這些 headers
// ========================================
function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Password, X-File-Meta, X-Line-Token',
    'Access-Control-Max-Age': '86400', // 預檢請求快取 24 小時
  };
}

// ========================================
// 主程式進入點
// 所有請求都會先經過這裡
// ========================================
export default {
  async scheduled(event, env, ctx) {
    // 只有每月轉檔一個排程；Cron 字串對不上就不做事，留一筆紀錄方便查
    if (event.cron === MONTHLY_CONVERT_CRON) {
      ctx.waitUntil(runMonthlyConvert(env));
    } else {
      console.log(`[scheduled] 沒有對應的工作：${event.cron}`);
    }
  },

  async fetch(request, env) {
    const headers = corsHeaders();
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // 瀏覽器在跨域請求前會先發 OPTIONS 預檢請求
    // 直接回應 204 讓瀏覽器知道可以繼續
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    try {
      // ========================================
      // 公開路由：不需要密碼，任何人都可以讀取
      // ========================================

      // 取得類別設定（公開，從 Google Sheet 讀取）
      if (path === '/categories' && method === 'GET') {
        const token = await getAccessToken(env);
        return await getCategories(token, headers);
      }

      // 列出指定資料夾下的子資料夾（公開）
      if (path === '/folders' && method === 'GET') {
        const token = await getAccessToken(env);
        const folderId = url.searchParams.get('folderId') || env.FOLDER_ID;
        return await listFolders(token, folderId, headers);
      }

      // 列出指定資料夾內的檔案（公開）
      if (path === '/files' && method === 'GET') {
        const token = await getAccessToken(env);
        const folderId = url.searchParams.get('folderId');
        return await listFiles(token, folderId, headers);
      }

      // 相簿分享短連結（公開）：給 LINE 預覽看相簿名稱與封面，打開後轉到圖庫頁
      const shareMatch = path.match(/^\/s\/([A-Za-z0-9_-]+)$/);
      if (shareMatch && method === 'GET') {
        const token = await getAccessToken(env);
        return await sharePage(token, shareMatch[1], url.origin);
      }

      // 取得發送對象清單（要認人：只有名單上可以排公告的人）
      if (path === '/users' && method === 'GET') {
        const token = await getAccessToken(env);
        const who = await checkLinePublisher(request, token);
        if (who.error) return planJson({ error: who.error, code: who.code }, headers, who.status);
        return planJson({
          me: who.me.userName,
          users: who.users.map(({ userId, userName }) => ({ userId, userName })),
        }, headers);
      }

      // 年度活動規劃（公開，不用密碼）：讀取全部活動
      if (path === '/plan' && method === 'GET') {
        const token = await getAccessToken(env);
        return await getPlanEvents(token, headers);
      }

      // 年度活動規劃：新增或修改一個活動（有 id 是修改）
      if (path === '/plan' && method === 'POST') {
        const token = await getAccessToken(env);
        return await savePlanEvent(token, await request.json(), headers);
      }

      // 年度活動規劃：刪除一個活動（填「刪除時間」，那一列不會真的刪掉）
      if (path === '/plan/delete' && method === 'POST') {
        const token = await getAccessToken(env);
        return await deletePlanEvent(token, await request.json(), headers);
      }

      // ========================================
      // 比對 UPLOAD_PASSWORD（不做任何 Drive 操作）。網頁已經拿掉登入，目前沒有呼叫；專案規定不刪既有路由，所以保留
      if (path === '/auth' && method === 'POST') {
        const { password: inputPassword } = await request.json();
        if (inputPassword === env.UPLOAD_PASSWORD) {
          return new Response(JSON.stringify({ ok: true }), {
            headers: { ...headers, 'Content-Type': 'application/json' },
          });
        } else {
          return new Response(JSON.stringify({ ok: false }), {
            status: 401,
            headers: { ...headers, 'Content-Type': 'application/json' },
          });
        }
      }

      // ========================================
      // 新增、上傳、改名、刪除等寫入路由：不用密碼，網頁上有網址的人都能用（/schedule 例外，要認人）

      // 取得 Google OAuth Token（下面的路由共用）
      const token = await getAccessToken(env);

      // 新增資料夾
      if (path === '/folders' && method === 'POST') {
        const { name, parentId } = await request.json();
        return await createFolder(
          token,
          name,
          parentId || env.FOLDER_ID, // 沒有指定父資料夾就放在根目錄
          headers
        );
      }

      // 取得 Google Drive Resumable Upload 網址
      // 前端拿到網址後直接 PUT 檔案到 Google，繞過 Worker 100MB request 上限
      if (path === '/upload-url' && method === 'POST') {
        const { fileName, mimeType, folderId } = await request.json();
        return await getUploadUrl(
          token,
          fileName,
          mimeType || 'application/octet-stream',
          folderId || env.FOLDER_ID,
          headers
        );
      }

      // 代理上傳（小檔案 fallback，<100MB）：接收瀏覽器的檔案轉傳給 Google Drive
      if (path === '/upload' && method === 'POST') {
        const { fileName, mimeType, folderId } = JSON.parse(
          decodeURIComponent(request.headers.get('X-File-Meta') || '{}')
        );

        const fileBuffer = await request.arrayBuffer();
        const boundary = '-------CloudflareWorkerBoundary';

        // 組合 multipart 請求內容
        const metadata = JSON.stringify({ name: fileName, parents: [folderId] });
        const metaPart = [
          `--${boundary}`,
          'Content-Type: application/json; charset=UTF-8',
          '',
          metadata,
          '',
        ].join('\r\n');

        const filePart = `--${boundary}\r\nContent-Type: ${mimeType || 'application/octet-stream'}\r\n\r\n`;
        const ending = `\r\n--${boundary}--`;

        // 把文字和二進位檔案合併成一個 ArrayBuffer
        const encoder = new TextEncoder();
        const metaBytes = encoder.encode(metaPart);
        const filePartBytes = encoder.encode(filePart);
        const endingBytes = encoder.encode(ending);

        const body = new Uint8Array(
          metaBytes.byteLength + filePartBytes.byteLength +
          fileBuffer.byteLength + endingBytes.byteLength
        );
        let offset = 0;
        body.set(metaBytes, offset); offset += metaBytes.byteLength;
        body.set(filePartBytes, offset); offset += filePartBytes.byteLength;
        body.set(new Uint8Array(fileBuffer), offset); offset += fileBuffer.byteLength;
        body.set(endingBytes, offset);

        // 一次送出 multipart 請求
        const uploadRes = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': `multipart/related; boundary=${boundary}`,
            },
            body: body,
          }
        );

        const result = await uploadRes.text();
        console.log('Google 回應狀態：', uploadRes.status);
        console.log('Google 回應內容：', result);
        return new Response(result, {
          status: uploadRes.status,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }

      // 重新命名檔案或資料夾
      if (path === '/rename' && method === 'PATCH') {
        const { id, newName } = await request.json();
        return await renameItem(token, id, newName, headers);
      }

      // 移至刪除區
      if (path === '/move' && method === 'PATCH') {
        const { id, fromParentId, trashFolderId } = await request.json();
        return await moveItem(token, id, fromParentId, trashFolderId, headers);
      }

      // 新增 LINE 排程（要認人：只有名單上可以排公告的人）
      if (path === '/schedule' && method === 'POST') {
        const who = await checkLinePublisher(request, token);
        if (who.error) return planJson({ error: who.error, code: who.code }, headers, who.status);
        return await addScheduleRow(token, await request.json(), who.users, headers);
      }

      // 安排表轉檔
      if (path === '/convert' && method === 'POST') {
        const { fileName } = await request.json();
        return await convertSchedule(token, env, fileName, headers);
      }

      // 讀取雲端上的 MP3（剪輯用，支援 Range 讓播放器可以拖曳）
      if (path === '/audio' && method === 'GET') {
        return await streamAudio(token, url.searchParams.get('fileId'), request.headers.get('Range'), headers);
      }

      // 取得「取代 MP3 內容」的續傳網址：檔案 ID 不變，原本的內容永久保留在雲端硬碟的版本記錄
      if (path === '/replace-url' && method === 'POST') {
        const { fileId } = await request.json();
        return await getReplaceUploadUrl(token, fileId, headers);
      }

      // 找不到對應路由
      return new Response('Not found', { status: 404, headers });

    } catch (err) {
      // 統一錯誤處理：把錯誤訊息回傳給前端方便除錯
      return new Response(
        JSON.stringify({ error: err.message }),
        {
          status: 500,
          headers: { ...headers, 'Content-Type': 'application/json' },
        }
      );
    }
  },
};

// ========================================
// Google OAuth：取得存取 Token
// 用 Service Account 的 JSON 金鑰產生 JWT
// 再換成 Google API 的 access token
// ========================================
// Token 快取（同一個 isolate 內重用，避免每個請求都重新簽 JWT 換 token）
let _tokenCache = { token: null, expiresAt: 0 };

async function getAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);

  // 提前 5 分鐘視為過期，避免用到剛好失效的 token
  if (_tokenCache.token && _tokenCache.expiresAt > now + 300) return _tokenCache.token;

  // 從環境變數讀取 Service Account 金鑰
  const key = JSON.parse(env.SERVICE_ACCOUNT_KEY);

  // 建立 JWT Header（指定演算法）
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // 建立 JWT Payload（聲明這個 token 的用途和有效期）
  const payload = btoa(JSON.stringify({
    iss: key.client_email,           // 發行者：Service Account email
    scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets', // 權限範圍：Drive + Sheets 讀寫
    aud: 'https://oauth2.googleapis.com/token',     // 接收者：Google Token 端點
    iat: now,                        // 發行時間
    exp: now + 3600,                 // 有效期：1 小時後過期
  })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // 用私鑰簽署 JWT
  const signingInput = `${header}.${payload}`;
  const privateKey = await importPrivateKey(key.private_key);
  const signature = await signJWT(signingInput, privateKey);
  const jwt = `${signingInput}.${signature}`;

  // 用 JWT 換取 Google access token
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  const data = await res.json();
  if (!data.access_token) {
    throw new Error('無法取得 Google Token：' + JSON.stringify(data));
  }
  _tokenCache = { token: data.access_token, expiresAt: now + (data.expires_in || 3600) };
  return data.access_token;
}

// 將 PEM 格式的私鑰轉換成 Web Crypto API 可用的格式
async function importPrivateKey(pem) {
  const pemContent = pem
    .replace(/-----[^-]+-----/g, '') // 移除 PEM 標頭和結尾
    .replace(/\s/g, '');             // 移除所有空白和換行
  const der = Uint8Array.from(atob(pemContent), c => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8',
    der.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

// 用私鑰對 JWT 內容進行 RS256 簽署
async function signJWT(input, key) {
  const encoded = new TextEncoder().encode(input);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoded);
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ========================================
// Google Drive API 操作函式
// ========================================

// 查詢 Drive 檔案並拿完所有分頁（Drive 預設一次只回 100 筆，最多 1000 筆）
async function listAllDriveFiles(token, query, fields, orderBy) {
  const files = [];
  let pageToken = '';
  do {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(${fields})&orderBy=${encodeURIComponent(orderBy)}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await res.json();
    if (data.error) return data;
    files.push(...(data.files || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return { files };
}

// 列出根資料夾下的所有子資料夾
async function listFolders(token, rootFolderId, headers) {
  // 查詢條件：在根資料夾內、是資料夾類型、沒有被刪除
  const data = await listAllDriveFiles(
    token,
    `'${rootFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    'id,name,createdTime',
    'name'
  );
  return new Response(JSON.stringify(data), {
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 在指定位置新增資料夾
async function createFolder(token, name, parentId, headers) {
  const res = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,                                                    // 資料夾名稱
      mimeType: 'application/vnd.google-apps.folder',         // 指定為資料夾類型
      parents: [parentId],                                     // 放在哪個資料夾裡
    }),
  });
  const data = await res.json();
  return new Response(JSON.stringify(data), {
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 列出指定資料夾內的所有檔案（不含子資料夾）
async function listFiles(token, folderId, headers) {
  // 查詢條件：在指定資料夾內、不是資料夾類型、沒有被刪除
  const data = await listAllDriveFiles(
    token,
    `'${folderId}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`,
    'id,name,size,createdTime,mimeType',
    'createdTime desc'
  );
  return new Response(JSON.stringify(data), {
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 相簿分享頁：LINE 等預覽讀 og 標籤（相簿名稱、固定說明、第一張照片），瀏覽器打開後馬上轉到圖庫頁
async function sharePage(token, folderId, shareOrigin) {
  // 依檔名排序的第一個照片（或影片）當封面，只查一筆
  const firstOf = async type => {
    const q = `'${folderId}' in parents and mimeType contains '${type}/' and trashed=false`;
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=name&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return (await res.json()).files?.[0];
  };
  const [folderRes, firstImage] = await Promise.all([
    fetch(
      `https://www.googleapis.com/drive/v3/files/${folderId}?fields=name,mimeType,trashed&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } }
    ),
    firstOf('image'),
  ]);
  const folder = await folderRes.json();
  const html = (status, body) => new Response(body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });

  if (!folderRes.ok || folder.mimeType !== 'application/vnd.google-apps.folder' || folder.trashed) {
    return html(404, `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0"><title>黎明寶庫</title></head>
<body style="font-family:sans-serif;text-align:center;padding:48px 16px;font-size:20px;color:#444">
<p>找不到這本相簿</p><p style="font-size:16px;color:#888">可能已經被移走或刪除</p></body></html>`);
  }

  const cover = firstImage || await firstOf('video');

  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const title = esc(folder.name);
  const description = esc(SHARE_DESCRIPTION);
  const image = cover
    ? `https://lh3.googleusercontent.com/d/${cover.id}=w600`
    : new URL('logo_10th.png', GALLERY_PAGE_URL).href;
  const target = `${GALLERY_PAGE_URL}?folderId=${folderId}&name=${encodeURIComponent(folder.name)}`;

  return html(200, `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} — 黎明寶庫</title>
<meta property="og:site_name" content="黎明寶庫">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(`${shareOrigin}/s/${folderId}`)}">
<meta property="og:type" content="website">
<script>location.replace(${JSON.stringify(target)});</script>
</head><body style="font-family:sans-serif;text-align:center;padding:48px 16px;font-size:20px;color:#444">
<p>正在打開「${title}」…</p>
<p><a href="${esc(target)}">沒有自動打開請按這裡</a></p></body></html>`);
}

// 重新命名檔案或資料夾
async function renameItem(token, fileId, newName, headers) {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: newName }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: data.error?.message || '改名失敗' }),
      { status: res.status, headers: { ...headers, 'Content-Type': 'application/json' } }
    );
  }
  return new Response(JSON.stringify(data), {
    status: res.status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 將檔案或資料夾移至刪除區（不真正刪除）
async function moveItem(token, fileId, fromParentId, trashFolderId, headers) {
  // 優先使用該類別自己的刪除區（同 Shared Drive 內），fallback 才用全域預設
  const targetTrash = trashFolderId || TRASH_FOLDER_ID;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?addParents=${targetTrash}&removeParents=${fromParentId}&supportsAllDrives=true&fields=id,parents`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: data.error?.message || '移動失敗' }),
      { status: res.status, headers: { ...headers, 'Content-Type': 'application/json' } }
    );
  }
  return new Response(JSON.stringify(data), {
    status: res.status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 從 Google Sheet 讀取類別設定
async function getCategories(token, headers) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/Sheet1!A:J`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();

  if (!data.values || data.values.length < 2) {
    return new Response(JSON.stringify({ categories: [] }), {
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // 第一列是標題，從第二列開始是資料
  const [, ...rows] = data.values;
  const categories = rows
    .filter(row => (row[7] || '').toUpperCase() === 'TRUE') // enabled = TRUE 才顯示
    .map(row => ({
      name:     row[0] || '',
      icon:     row[1] || '📁',
      type:     row[2] || 'drive',   // 'drive' 或 'link'
      id:       row[3] || null,      // Google Drive 資料夾 ID
      url:      row[4] || null,      // 外部連結（type=link 時）
      sort:     row[5] || 'asc',     // 'asc' 或 'desc'
      noUpload:     (row[6] || '').toUpperCase() === 'TRUE',
      linePublish:  (row[8] || '').toUpperCase() === 'TRUE', // I欄：是否顯示 LINE 發布按鈕
      trashFolderId: row[9] || null, // J欄：此類別專屬的刪除區資料夾 ID（同 Shared Drive 內）
    }));

  return new Response(JSON.stringify({ categories }), {
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 從 Config 頁籤讀取指定 key 的設定值（A=key, B=value）
async function getConfigValue(token, key) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/Config!A:B`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  const row = (data.values || []).slice(1).find(r => r[0] === key);
  return row?.[1] || null;
}

// ========================================
// 排公告（line.html）：認人、發送對象、寫進排程試算表
// ========================================

// 讀 Users 頁籤：A userId｜B 名稱｜C 加入時間｜D 可排公告（TRUE 才能排）
async function readLineUsers(token) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SCHEDULE_SHEET_ID}/values/Users!A:D`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  if (data.error) throw new Error('讀不到發送對象名單：' + data.error.message);
  return (data.values || []).slice(1)
    .filter(row => row[0] && row[1])
    .map(row => ({
      userId: String(row[0]).trim(),
      userName: String(row[1]).trim(),
      canPublish: String(row[3] || '').trim().toUpperCase() === 'TRUE',
    }));
}

// 確認是誰：網頁帶來的 LINE 登入憑證（ID token）交給 LINE 驗證，再對名單
// 不能相信網頁自己說的 userId，一定要用 LINE 驗證後回傳的 sub
async function checkLinePublisher(request, token) {
  if (!LINE_LOGIN_CHANNEL_ID) {
    return { status: 503, code: 'notset', error: '排公告還沒設定完成，請聯絡管理同工' };
  }
  const idToken = request.headers.get('X-Line-Token');
  if (!idToken) return { status: 401, code: 'login', error: '請先用 LINE 登入' };

  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: LINE_LOGIN_CHANNEL_ID }).toString(),
  });
  if (res.status >= 500) {
    return { status: 502, code: 'line', error: 'LINE 暫時沒有回應，請稍後再試' };
  }
  const info = await res.json();
  if (!res.ok || info.aud !== LINE_LOGIN_CHANNEL_ID || !info.sub) {
    return { status: 401, code: 'login', error: 'LINE 登入過期了，請重新登入' };
  }

  const users = await readLineUsers(token);
  const me = users.find(u => u.userId === info.sub);
  if (!me || !me.canPublish) {
    return { status: 403, code: 'denied', error: '你還沒有排公告的權限，請聯絡管理同工' };
  }
  return { me, users };
}

// 檢查排程內容，有問題回傳要給使用者看的話，沒問題回傳 null
function lineScheduleProblem(body, users) {
  const s = v => String(v || '').trim();
  const m = s(body.time).match(/^(\d{4})-(\d{2})-(\d{2}) ([01]\d|2[0-3]):(00|30)$/);
  if (!m) return '請選擇發送時間';
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (day.getUTCDate() !== +m[3] || day.getUTCMonth() !== +m[2] - 1) return '沒有這一天，請重選日期';
  if (Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00`) <= Date.now()) {
    return '這個時間已經過了，請選之後的時間';
  }
  if (body.targetId !== 'ALL' && !users.some(u => u.userId === body.targetId)) return '請選擇發送對象';

  const isImage = /^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+$/.test(s(body.content));
  if (body.type === 'text') {
    if (!s(body.content)) return '請輸入文字內容';
    if (s(body.content).length > 5000) return '文字太長了，最多 5000 字';
  } else if (body.type === 'image') {
    if (!isImage) return '請選擇圖片';
  } else if (body.type === 'flex') {
    if (!isImage) return '請選擇封面圖片';
    if (!s(body.title)) return '請輸入卡片標題';
    if (s(body.title).length > 100) return '卡片標題太長了，最多 100 字';
    if (/[|｜]/.test(s(body.desc) + s(body.btnLabel) + s(body.btnUrl))) return '說明和按鈕不能用「｜」這個符號';
    if (!s(body.btnLabel) !== !s(body.btnUrl)) return '按鈕的文字和網址要一起填，或都不填';
    if (s(body.btnLabel).length > 20) return '按鈕文字太長了，最多 20 字';
    if (s(body.btnUrl) && !/^https?:\/\/[^\s]+$/.test(s(body.btnUrl))) return '按鈕網址要從 http 開始';
  } else {
    return '請選擇訊息種類';
  }
  return null;
}

// 新增一列 LINE 排程到排程 Sheet
// 欄位：A發送時間 B對象ID C對象名稱 D訊息類型 E內容/圖片URL F標題 G描述+按鈕 H建立時間 I狀態
// 使用者打的字前面加 '，照字存，不會變成公式或日期
async function addScheduleRow(token, body, users, headers) {
  const problem = lineScheduleProblem(body, users);
  if (problem) return planJson({ error: problem, code: 'input' }, headers, 400);

  const s = v => String(v || '').trim();
  const isFlex = body.type === 'flex';
  const target = users.find(u => u.userId === body.targetId);
  const row = [
    s(body.time),
    body.targetId,
    target ? "'" + target.userName : 'ALL',
    body.type,
    body.type === 'text' ? "'" + s(body.content) : s(body.content),
    isFlex ? "'" + s(body.title) : '',
    isFlex ? "'" + [body.desc, body.btnLabel, body.btnUrl].map(s).join('｜') : '',
    taipeiNowText(),
    '待發送',
  ];

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SCHEDULE_SHEET_ID}/values/Schedule!A:I:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [row] }),
    }
  );
  const data = await res.json();
  if (data.error) throw new Error('排程沒有存進去：' + data.error.message);
  return planJson({ ok: true }, headers);
}

// ========================================
// 年度活動規劃（planner.html）
// 「活動」分頁（含標題列）：A 編號｜B 團契｜C 活動名稱｜D 開始日期｜E 結束日期｜F 誰會參加｜G 狀態｜H 時間｜I 備註｜J 建立時間｜K 修改時間｜L 刪除時間
// 刪除只填 L，不刪列：修改是用列的位置寫回去，刪列會讓位置跑掉
// ========================================

function planJson(data, headers, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// 台灣時間 yyyy-mm-dd hh:mm，和試算表時間欄的格式相同
function taipeiNowText() {
  const t = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}

function isPlanDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
}

function planGroupCode(name) {
  const code = Object.keys(PLAN_GROUPS).find(c => PLAN_GROUPS[c] === name);
  if (code) return code;
  return PLAN_GROUP_OLD_NAMES[name] || null;
}

// 讀「活動」分頁第 2 列以後；陣列第 0 筆是試算表第 2 列
async function readPlanRows(token) {
  const range = encodeURIComponent('活動!A2:L');
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${PLANNER_SHEET_ID}/values/${range}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  if (data.error) throw new Error('讀不到活動試算表：' + data.error.message);
  return data.values || [];
}

// 試算表的一列 → 前端用的活動；已刪除、沒有編號、團契或日期認不得的列傳回 null（不顯示）
function planRowToEvent(row) {
  const cell = i => String(row[i] || '').trim();
  const id = cell(0);
  const group = planGroupCode(cell(1));
  const date = cell(3);
  if (!id || !group || !isPlanDate(date) || cell(11)) return null;

  let audience = Object.keys(PLAN_AUDIENCE).find(k => PLAN_AUDIENCE[k] === cell(5));
  if (!audience) {
    const code = planGroupCode(cell(5));
    if (PLAN_DISTRICT_GROUPS.includes(code)) audience = code;
  }
  if (!audience) audience = PLAN_CHURCH_WIDE.includes(group) ? 'all' : 'self';

  const ev = {
    id,
    group,
    title: cell(2) || '（沒有名稱）',
    date,
    audience,
    status: cell(6) === '確定' ? 'confirmed' : 'tentative',
  };
  if (isPlanDate(cell(4)) && cell(4) > date) ev.endDate = cell(4);
  if (/^\d{1,2}:\d{2}$/.test(cell(7))) ev.time = cell(7).padStart(5, '0');
  if (cell(8)) ev.note = cell(8);
  return ev;
}

// 檢查前端送來的活動，有問題回傳給使用者看的訊息
function planCheck(ev) {
  if (!ev || typeof ev !== 'object') return '資料格式不對';
  if (!PLAN_GROUPS[ev.group]) return '不認得這個團契';
  const title = String(ev.title || '').trim();
  if (!title) return '請填活動名稱';
  if (title.length > 60) return '活動名稱請在 60 個字以內';
  if (!isPlanDate(ev.date)) return '日期格式不對';
  if (ev.endDate && (!isPlanDate(ev.endDate) || ev.endDate < ev.date)) return '「到哪一天」不能比開始日期早';
  if (!PLAN_AUDIENCE[ev.audience] && !PLAN_DISTRICT_GROUPS.includes(ev.audience)) return '「誰會參加」不對';
  if (ev.audience === 'few' && !PLAN_FEW_GROUPS.includes(ev.group)) return '「誰會參加」不對';
  if (ev.status !== 'tentative' && ev.status !== 'confirmed') return '「日期定了嗎」不對';
  if (ev.time && !/^\d{2}:\d{2}$/.test(ev.time)) return '時間格式不對';
  if (String(ev.note || '').length > 500) return '備註請在 500 個字以內';
  return '';
}

// 整理成要存的樣子（去掉多餘的欄位與空白）
function planNormalize(ev, id) {
  const out = {
    id,
    group: ev.group,
    title: String(ev.title).trim(),
    date: ev.date,
    audience: ev.audience,
    status: ev.status,
  };
  if (ev.endDate && ev.endDate > ev.date) out.endDate = ev.endDate;
  if (ev.time) out.time = ev.time;
  const note = String(ev.note || '').trim();
  if (note) out.note = note;
  return out;
}

// A～I 欄；名稱和備註前面加 ' ，試算表才會照字存，不會變成公式、數字或日期
function planEventToRow(ev) {
  return [
    ev.id,
    PLAN_GROUPS[ev.group],
    "'" + ev.title,
    ev.date,
    ev.endDate || '',
    PLAN_AUDIENCE[ev.audience] || PLAN_GROUPS[ev.audience],
    ev.status === 'confirmed' ? '確定' : '暫定',
    ev.time || '',
    ev.note ? "'" + ev.note : '',
  ];
}

async function getPlanEvents(token, headers) {
  const rows = await readPlanRows(token);
  const events = rows.map(planRowToEvent).filter(Boolean);
  return planJson({ events }, headers);
}

// body = { event }；event 有 id 就修改那一列，沒有就新增一列
async function savePlanEvent(token, body, headers) {
  const input = body && body.event;
  const problem = planCheck(input);
  if (problem) return planJson({ error: problem }, headers, 400);

  const now = taipeiNowText();
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${PLANNER_SHEET_ID}/values`;
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  if (input.id) {
    const ev = planNormalize(input, String(input.id).trim());
    const rows = await readPlanRows(token);
    const i = rows.findIndex(r => String(r[0] || '').trim() === ev.id);
    if (i < 0 || String(rows[i][11] || '').trim()) {
      return planJson({ error: '找不到這個活動，可能已經被刪除了' }, headers, 404);
    }
    const rowNo = i + 2;
    const res = await fetch(`${base}:batchUpdate`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `活動!A${rowNo}:I${rowNo}`, values: [planEventToRow(ev)] },
          { range: `活動!K${rowNo}`, values: [[now]] },
        ],
      }),
    });
    const data = await res.json();
    if (data.error) throw new Error('存檔失敗：' + data.error.message);
    return planJson({ event: ev }, headers);
  }

  const ev = planNormalize(input, 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const res = await fetch(
    `${base}/${encodeURIComponent('活動!A:L')}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`,
    {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ values: [planEventToRow(ev).concat([now, now, ''])] }),
    }
  );
  const data = await res.json();
  if (data.error) throw new Error('存檔失敗：' + data.error.message);
  return planJson({ event: ev }, headers);
}

// body = { id }；在「刪除時間」填上現在的時間
async function deletePlanEvent(token, body, headers) {
  const id = body && typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) return planJson({ error: '缺少活動編號' }, headers, 400);
  const rows = await readPlanRows(token);
  const i = rows.findIndex(r => String(r[0] || '').trim() === id);
  if (i < 0) return planJson({ error: '找不到這個活動' }, headers, 404);
  if (String(rows[i][11] || '').trim()) return planJson({ ok: true }, headers);

  const range = encodeURIComponent(`活動!L${i + 2}`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${PLANNER_SHEET_ID}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [[taipeiNowText()]] }),
    }
  );
  const data = await res.json();
  if (data.error) throw new Error('刪除失敗：' + data.error.message);
  return planJson({ ok: true }, headers);
}

// 向 Google Drive 申請一個 Resumable Upload 網址
// 前端拿到這個網址後，直接把檔案上傳到 Google，不經過 Worker
// 這樣可以支援超大檔案，也不會佔用 Worker 的資源
async function getUploadUrl(token, fileName, mimeType, folderId, headers) {
  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': mimeType, // 告訴 Google 即將上傳的檔案類型
        Origin: ALLOWED_ORIGIN,            // 讓簽出的 URL 接受該 origin 跨域 PUT
      },
      body: JSON.stringify({
        name: fileName,        // 上傳後的檔案名稱
        parents: [folderId],   // 放在哪個資料夾
      }),
    }
  );
  // Google 會回傳一個臨時的上傳網址（有效期約 1 週）
  const uploadUrl = res.headers.get('Location');
  return new Response(JSON.stringify({ uploadUrl }), {
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

// ========================================
// 錄音剪輯：讀取原始 MP3、把原檔內容換成剪好的版本
// ========================================

// 取得 MP3 的資訊；不是 MP3 就回傳 null（避免這兩個路由被拿來讀取或覆蓋其他檔案）
async function getMp3Meta(token, fileId, fields) {
  if (!/^[\w-]+$/.test(fileId || '')) return null;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?fields=mimeType,name,${fields}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) return null;
  const meta = await res.json();
  return meta.mimeType === 'audio/mpeg' || /\.mp3$/i.test(meta.name || '') ? meta : null;
}

// 把雲端上的 MP3 串流給瀏覽器；播放器拖曳時會帶 Range，只回傳需要的片段
async function streamAudio(token, fileId, range, headers) {
  const meta = await getMp3Meta(token, fileId, 'size');
  if (!meta) {
    return new Response(JSON.stringify({ error: '只支援雲端上的 MP3 檔案' }), {
      status: 400, headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}`, ...(range && { Range: range }) } }
  );
  if (!res.ok) {
    return new Response(JSON.stringify({ error: `讀取檔案失敗（${res.status}）` }), {
      status: res.status, headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
  const out = new Headers({
    ...headers,
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store', // 剪輯後內容會變，不要用到舊的快取
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range',
  });
  for (const name of ['Content-Length', 'Content-Range']) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(res.body, { status: res.status, headers: out });
}

// 建立「取代 MP3 內容」的續傳網址
// 取代前先把目前的內容設成永久保留，剪錯了還能從雲端硬碟的「管理版本」找回來
async function getReplaceUploadUrl(token, fileId, headers) {
  const reply = (body, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...headers, 'Content-Type': 'application/json' },
  });
  const meta = await getMp3Meta(token, fileId, 'headRevisionId');
  if (!meta?.headRevisionId) return reply({ error: '只支援取代雲端上的 MP3 檔案' }, 400);

  const keep = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}/revisions/${meta.headRevisionId}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ keepForever: true }),
    }
  );
  if (!keep.ok) {
    const err = await keep.json().catch(() => ({}));
    return reply({ error: `無法保留原始版本，已取消：${err.error?.message || keep.status}` }, 500);
  }

  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=resumable&supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': 'audio/mpeg',
        Origin: ALLOWED_ORIGIN, // 讓簽出的網址接受該 origin 跨域 PUT
      },
      body: '{}', // 只換內容，檔名等資訊不變
    }
  );
  const uploadUrl = res.headers.get('Location');
  if (!uploadUrl) return reply({ error: `建立上傳失敗（${res.status}）` }, 500);
  return reply({ uploadUrl });
}

// ========================================
// 安排表轉檔功能
// ========================================

// 網頁「轉檔」按鈕：從檔名取年月後轉檔
async function convertSchedule(token, env, fileName, headers) {
  // 1. 解析西元年月（支援 yyyy-MM、yyyyMM 開頭）
  const ym = parseScheduleYearMonth(fileName);
  if (!ym) {
    return new Response(JSON.stringify({ error: '無法從檔名解析年月，請確認格式為 yyyy-MM 或 yyyyMM' }), {
      status: 400, headers: { ...headers, 'Content-Type': 'application/json' }
    });
  }
  try {
    const result = await runScheduleConvert(token, env, ym.year, ym.month);
    return new Response(JSON.stringify({ success: true, ...result }), {
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message, ...(e.debug && { debug: e.debug }) }), {
      status: e.status || 500, headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
}

// 主流程：讀 xlsx → 解析 → 寫入 Google Sheet（網頁按鈕與每月排程共用）
// 失敗時丟出錯誤，error.status 是對應的 HTTP 狀態碼
async function runScheduleConvert(token, env, year, month) {
  const rocYear = year - 1911; // 民國年
  const tabName = `${rocYear}${month}`; // 例：11505

  // 2. 在來源資料夾找對應 xlsx（民國年命名）
  const xlsxFile = await findScheduleXlsx(token, rocYear, month);
  if (!xlsxFile) throw convertError(404, `找不到來源檔案：${rocYear}${month}安排表.xlsx（資料夾 A）`);

  // 3. 將 xlsx 下載後重新上傳為 Google Sheet（比 copy 更可靠）
  const tempSheet = await importXlsxAsGoogleSheet(token, xlsxFile.id, `_temp_convert_${tabName}`);
  if (!tempSheet?.id) {
    throw convertError(500, `轉換 xlsx 失敗：${tempSheet?.error?.message || JSON.stringify(tempSheet)}`);
  }

  let scheduleRows = [];
  let rawData = [];
  let usedGemini = false;
  try {
    // 4. 讀取 sheet 所有資料
    rawData = await readAllSheetValues(token, tempSheet.id);

    // 5. 程式化解析（優先）→ Gemini fallback
    const progResult = parseScheduleProgrammatically(rawData, year, month);
    console.log('[convert] prog:', progResult.log.join(' | '));

    if (progResult.ok) {
      scheduleRows = progResult.rows;
    } else {
      usedGemini = true;
      console.log('[convert] 改用 Gemini');
      const geminiResult = await parseScheduleWithGemini(token, env, rawData, year, month);
      scheduleRows = geminiResult.rows;
      if (scheduleRows.length === 0) {
        throw convertError(500, 'Gemini 解析結果為空', {
          rawDataRows: rawData.length,
          geminiRaw: geminiResult.raw,
          finishReason: geminiResult.finishReason,
          apiError: geminiResult.apiError,
          progLog: progResult.log,
        });
      }
    }
  } finally {
    // 6. 無論成功與否都刪除暫存 sheet
    await driveDeleteFile(token, tempSheet.id);
  }

  // 7. 在輸出資料夾找或建立年度 Google Sheet
  const yearSheetTitle = `${year}年安排表`;
  const yearSheetId = await findOrCreateYearSheet(token, yearSheetTitle);

  // 8. 新增或更新對應月份頁籤，寫入清單資料
  await writeScheduleTab(token, yearSheetId, tabName, scheduleRows);

  // 9. 回傳結果
  return {
    sheetId: yearSheetId,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${yearSheetId}/edit#gid=0`,
    tabName,
    rowCount: scheduleRows.length,
    parser: usedGemini ? 'gemini' : 'programmatic',
  };
}

function convertError(status, message, debug) {
  const err = new Error(message);
  err.status = status;
  if (debug) err.debug = debug;
  return err;
}

// 從檔名解析西元年月
function parseScheduleYearMonth(fileName) {
  let m = fileName.match(/^(\d{4})-(\d{2})/);
  if (m) return { year: parseInt(m[1]), month: m[2] };
  m = fileName.match(/^(\d{4})(\d{2})/);
  if (m) return { year: parseInt(m[1]), month: m[2] };
  return null;
}

// ========================================
// 每月自動轉檔（由 MONTHLY_CONVERT_CRON 觸發）
// ========================================

// 轉檔「下個月」的安排表；25 號只補做 20 號沒成功的，已經轉好的不覆蓋
async function runMonthlyConvert(env) {
  const token = await getAccessToken(env);
  const taipei = new Date(Date.now() + 8 * 60 * 60 * 1000); // 用 UTC 欄位讀台灣時間
  const next = new Date(Date.UTC(taipei.getUTCFullYear(), taipei.getUTCMonth() + 1, 1));
  const year = next.getUTCFullYear();
  const month = String(next.getUTCMonth() + 1).padStart(2, '0');
  const tabName = `${year - 1911}${month}`;
  const isRetryDay = taipei.getUTCDate() >= 25;

  try {
    if (isRetryDay && await scheduleTabHasData(token, year, tabName)) {
      console.log(`[monthlyConvert] ${tabName} 已經轉好，略過`);
      return;
    }
    const result = await runScheduleConvert(token, env, year, month);
    console.log(`[monthlyConvert] ${tabName} 完成：${result.rowCount} 筆（${result.parser}）`);
    await notifyConvert(token, `✅ ${tabName} 安排表已自動轉檔，共 ${result.rowCount} 筆\n${result.sheetUrl}`);
  } catch (e) {
    console.error(`[monthlyConvert] ${tabName} 失敗：${e.message}`);
    const hint = isRetryDay
      ? '請把安排表 xlsx 放進來源資料夾後，到黎明寶庫按「轉檔」。'
      : '25 號會再自動試一次；也可以放好 xlsx 後到黎明寶庫按「轉檔」。';
    await notifyConvert(token, `⚠️ ${tabName} 安排表自動轉檔失敗\n${e.message}\n${hint}`);
  }
}

// 年度安排表裡該月頁籤是否已經有資料（標題列下面有第一筆就算）
async function scheduleTabHasData(token, year, tabName) {
  const sheetId = await findYearSheet(token, `${year}年安排表`);
  if (!sheetId) return false;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(tabName)}!A2:A2`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) return false; // 頁籤還不存在
  const data = await res.json();
  return !!data.values?.length;
}

// 把自動轉檔的結果（成功或失敗）交給小幫手 LINE 帳號，通知 Config 頁籤 convert_notify 指定的人
// 值填「Line發送功能(小幫手)」Users 頁籤裡的顯示名稱，多人用逗號分隔
async function notifyConvert(token, message) {
  const setting = await getConfigValue(token, 'convert_notify');
  if (!setting) {
    console.error('[monthlyConvert] Config 頁籤沒有設定 convert_notify，無法發 LINE 通知');
    return;
  }
  const usersRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SCHEDULE_HELPER_SHEET_ID}/values/Users!A:B`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const users = ((await usersRes.json()).values || []).slice(1); // 跳過標題列
  const time = nextHalfHourTaipei();
  const rows = [];
  for (const name of setting.split(/[,，、]/).map(s => s.trim()).filter(Boolean)) {
    const user = users.find(([userId, userName]) => userId && (userName || '').trim() === name);
    if (!user) {
      console.error(`[monthlyConvert] 小幫手 Users 頁籤找不到「${name}」`);
      continue;
    }
    // A 發送時間｜B 對象｜C 類型｜D 內容｜E、F 不用｜G 狀態＝pending 才會被發送程式撿走
    rows.push([time, user[0], 'text', message, '', '', 'pending']);
  }
  if (!rows.length) return;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${SCHEDULE_HELPER_SHEET_ID}/values/Schedule!A:G:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows }),
    }
  );
  if (!res.ok) console.error(`[monthlyConvert] 寫入小幫手 LINE 排程失敗：HTTP ${res.status}`);
}

// 下一個半點的台灣時間，格式和小幫手 Schedule 頁籤相同：yyyy/MM/dd HH:mm
function nextHalfHourTaipei() {
  const t = new Date(Date.now() + 8 * 60 * 60 * 1000);
  t.setUTCMinutes(t.getUTCMinutes() < 30 ? 30 : 60, 0, 0);
  const p = n => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}/${p(t.getUTCMonth() + 1)}/${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}

// 在來源資料夾搜尋民國年命名的 xlsx
async function findScheduleXlsx(token, rocYear, month) {
  const q = `'${SCHEDULE_SOURCE_FOLDER_ID}' in parents and name contains '${rocYear}${month}' and name contains '安排表' and trashed=false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  return data.files?.[0] || null;
}

// 將 Drive 檔案複製為 Google Sheet 格式
// 下載 xlsx 再以 multipart upload 轉為 Google Sheet（比 files.copy 更可靠）
// files.copy 直接複製並轉換格式，指定 parent 為 Shared Drive 輸出資料夾避免個人配額問題
async function importXlsxAsGoogleSheet(token, fileId, name) {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}/copy?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mimeType: 'application/vnd.google-apps.spreadsheet',
        name,
        parents: [SCHEDULE_OUTPUT_FOLDER_ID],
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) return { error: data.error || { message: `HTTP ${res.status}` } };
  return data; // { id, name, ... }
}

// 讀取 Google Sheet 所有欄位值
async function readAllSheetValues(token, spreadsheetId) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:Z`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json();
  return data.values || [];
}

// 刪除 Drive 檔案
async function driveDeleteFile(token, fileId) {
  await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
  );
}

// 用 Gemini 解析安排表，回傳 [{ date, person, job }]
async function parseScheduleWithGemini(token, env, rawData, year, month) {
  const tableStr = rawData.map(row => row.join('\t')).join('\n');

  // prompt 從 Config 頁籤讀取，{{year}} / {{month}} 為佔位符
  let promptTemplate = await getConfigValue(token, 'convert_prompt');
  if (!promptTemplate) throw new Error('未在 Config 頁籤設定 convert_prompt，請至 Google Sheet 新增');
  const prompt = promptTemplate
    .replaceAll('{{year}}', year)
    .replaceAll('{{month}}', parseInt(month)) + `\n\n原始資料：\n${tableStr}`;

  let data;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
      }
    );
    data = await res.json();
    // 若成功或非過載錯誤，不再重試
    if (data.candidates || !data.error || attempt === 3) break;
    await new Promise(r => setTimeout(r, attempt * 3000));
  }
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const finishReason = data.candidates?.[0]?.finishReason || '';
  const apiError = data.error?.message || '';

  // 從回傳文字中抽取 JSON 陣列（相容 ```json ... ``` 或純文字）
  const match = rawText.match(/\[[\s\S]*\]/);
  if (!match) {
    return { rows: [], raw: rawText.slice(0, 800), finishReason, apiError };
  }
  try {
    return { rows: JSON.parse(match[0]), raw: '', finishReason, apiError };
  } catch (e) {
    return { rows: [], raw: rawText.slice(0, 800), finishReason, apiError };
  }
}

// ─────────────────────────────────────────────────────────────
// 程式化安排表解析（不依賴 AI，Gemini 僅作 fallback）
//
// 設計原則：
//   - 用表頭文字（非欄號 A~L）定位各職務欄，容忍 K/L 對調
//   - 值日不轉入排程
//   - `-` 視為空白跳過
//   - 公告列（聯契旅遊茶會等）只抓時時禱告
//   - 週三查經：C=主領(領會)，D 抓「帶領：人名/人名」→ 查經帶領
//   - 週二/五 C+D 合併：主領\n聚會類型：\n分享人員 → 主領=領會，分享者=聚會類型
//   - 底部一/二/三行：安息日讀經帶領、午餐悟性禱告、愛餐清潔
// ─────────────────────────────────────────────────────────────
function parseScheduleProgrammatically(rawData, year, month) {
  const log = [];
  const rows = [];
  const monthNum = parseInt(month);

  if (!rawData || rawData.length < 4) {
    log.push('rawData 不足');
    return { rows, log, ok: false };
  }

  // ── 1. 找主表頭列（A 欄 = 「日期」）
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rawData.length, 10); i++) {
    if ((rawData[i]?.[0] || '').toString().trim() === '日期') {
      headerIdx = i; break;
    }
  }
  if (headerIdx < 0) {
    log.push('找不到表頭列（A欄=日期）');
    return { rows, log, ok: false };
  }

  // ── 2. 偵測子表頭列（接待 1F/2F，通常是表頭下一列）
  let subIdx = -1;
  const nextRow = rawData[headerIdx + 1] || [];
  if (!nextRow[0] && nextRow.some(c => c && /[12]F|大廳|會堂/.test(c.toString()))) {
    subIdx = headerIdx + 1;
  }

  // ── 3. 建立欄位 index → job 對應表（靠表頭文字，不靠欄號）
  const mainHdr = rawData[headerIdx] || [];
  const subHdr  = subIdx >= 0 ? rawData[subIdx] : [];
  const jobMap  = {}; // 0-based col index → job name

  for (let c = 2; c < Math.max(mainHdr.length, 13); c++) {
    const m = (mainHdr[c] || '').toString().replace(/\s/g, '');
    const s = (subHdr[c]  || '').toString().replace(/\s/g, '');
    let job = '';

    if      (m === '接待')                job = s.includes('1F') ? '接待1F' : '接待';
    else if (!m && s.includes('2F'))       job = '接待2F';
    else if (/^時時/.test(m))             job = '時時禱告';
    else if (/視聽/.test(m))              job = '視聽';
    else if (m === '值日')                continue; // 值日不轉
    else if (m)                            job = m;
    else                                   continue;

    jobMap[c] = job;
  }
  log.push('jobMap:' + JSON.stringify(jobMap));

  // ── 4. 逐列掃描資料行
  const dataStart = (subIdx >= 0 ? subIdx : headerIdx) + 1;
  let day = null;
  let bottomStart = -1;

  for (let r = dataStart; r < rawData.length; r++) {
    const row  = rawData[r] || [];
    const aVal = (row[0] || '').toString().trim();
    const bVal = (row[1] || '').toString().trim(); // 星期
    const cVal = (row[2] || '').toString().trim(); // 領會/主領/公告

    // 底部彙整列偵測（一、二、三、...）
    if (/^[一二三四]、/.test(aVal)) { bottomStart = r; break; }

    // 更新當前日期（A欄出現數字表示新的一天）
    if (aVal && /^\d/.test(aVal)) {
      const d = parseFloat(aVal);
      if (!isNaN(d)) day = Math.round(d);
    }
    if (!day || !bVal) continue;

    const date = `${year}/${monthNum}/${day}`;

    // ── 4a. 公告列：只抓時時禱告
    if (_isAnnouncement(row, cVal, bVal)) {
      _pickJobs(rows, date, row, jobMap, ['時時禱告']);
      continue;
    }

    // ── 4b. 週三（查經聚會）
    if (bVal === '三') {
      if (cVal && cVal !== '-') {
        splitNames(cVal).forEach(p => rows.push({ date, person: p, job: '領會' }));
      }
      // D 欄：「帶領：人名/人名，進度：...」→ 查經帶領
      const dVal = (row[3] || '').toString().trim();
      if (dVal && dVal !== '-') {
        const m = dVal.match(/帶領[：:]\s*([^，,。\n]+)/);
        if (m) {
          m[1].trim().split(/[/／、\s]+/).filter(Boolean).forEach(p => {
            rows.push({ date, person: p.trim(), job: '查經帶領' });
          });
        }
      }
      // 週三只取視聽、時時禱告
      _pickJobs(rows, date, row, jobMap, ['視聽', '時時禱告']);
      continue;
    }

    // ── 4c. 一般服事日（週二/五/六上/六下/日）
    if (cVal && cVal !== '-') {
      if (cVal.includes('\n')) {
        // 格式：主領\n聚會類型：\n分享人員
        const parts = cVal.split('\n').map(s => s.trim()).filter(Boolean);
        const leader   = parts[0] || '';
        const typeRaw  = parts[1] || '';
        const shareStr = parts[2] || '';

        splitNames(leader).forEach(p => rows.push({ date, person: p, job: '領會' }));
        if (shareStr) {
          const shareJob = typeRaw.replace(/[：:]\s*$/, '').trim() || '分享';
          splitNames(shareStr).forEach(p => rows.push({ date, person: p, job: shareJob }));
        }
      } else {
        // 純主領
        splitNames(cVal).forEach(p => rows.push({ date, person: p, job: '領會' }));
      }
    }

    // 其他欄（D翻譯, E領詩, F司琴, G接待1F, H接待2F, I車管, J視聽, L時時禱告）
    for (const [ci, job] of Object.entries(jobMap)) {
      const idx = parseInt(ci);
      if (idx === 2) continue; // C 欄已處理
      const v = (row[idx] || '').toString().trim();
      if (!v || v === '-') continue;
      splitNames(v).forEach(p => rows.push({ date, person: p, job }));
    }
  }

  // ── 5. 底部彙整列（安息日讀經帶領、午餐悟性禱告、愛餐清潔）
  if (bottomStart >= 0) {
    const LABELS = {
      '一': '安息日讀經帶領',
      '二': '安息日午餐悟性禱告',
      '三': '愛餐清潔',
      // 四 = 會議公告，跳過
    };
    for (let r = bottomStart; r < rawData.length; r++) {
      const text = (rawData[r] || []).map(c => (c || '').toString()).join('');
      if (!text.trim()) continue;
      const numMatch = text.match(/^([一二三四])[、，]/);
      const job = numMatch ? LABELS[numMatch[1]] : null;
      if (!job) continue;

      // 解析「N日人名段」，分隔符為 /
      const pat = /(\d+)日([^/／\d]+)/g;
      let m;
      while ((m = pat.exec(text)) !== null) {
        const dt = `${year}/${monthNum}/${parseInt(m[1])}`;
        splitNames(m[2].trim()).forEach(p => {
          if (p.length >= 2) rows.push({ date: dt, person: p, job });
        });
      }
    }
  }

  log.push(`共 ${rows.length} 筆`);
  return { rows, log, ok: rows.length > 0 };
}

// 判斷是否為公告列（無正式服事，只有時時禱告）
function _isAnnouncement(row, cVal, weekday) {
  if (!cVal || cVal === '-') return false;       // 空/dash → 普通無服事日
  if (cVal.includes('\n')) return false;          // 主領+聚會類型格式 → 非公告
  if (weekday === '三') return false;             // 週三 C 欄是主領
  // 如果翻譯/領詩/司琴有值 → 正式服事
  const d = (row[3] || '').toString().trim();
  const e = (row[4] || '').toString().trim();
  const f = (row[5] || '').toString().trim();
  if ((d && d !== '-') || (e && e !== '-') || (f && f !== '-')) return false;
  // C 欄含公告關鍵字，或字數超過 8（無法是人名）
  return cVal.length > 8 || /聯契|旅遊|茶會|福音|地點[：:]|職務會/.test(cVal);
}

// 只抓指定 job 集合對應的欄位
function _pickJobs(rows, date, row, jobMap, allowed) {
  const set = new Set(allowed);
  for (const [ci, job] of Object.entries(jobMap)) {
    if (!set.has(job)) continue;
    const v = (row[parseInt(ci)] || '').toString().trim();
    if (!v || v === '-') continue;
    splitNames(v).forEach(p => rows.push({ date, person: p, job }));
  }
}

// 拆分多人字串（空格、全形空格、頓號分隔）
function splitNames(val) {
  if (!val) return [];
  return val
    .split(/[\s　、，,]+/)
    .map(p => p.trim())
    .filter(p => p && p !== '-' && p.length >= 2);
}

// 在輸出資料夾找年度 Google Sheet，找不到回傳 null
async function findYearSheet(token, title) {
  const q = `'${SCHEDULE_OUTPUT_FOLDER_ID}' in parents and name='${title}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const searchData = await searchRes.json();
  return searchData.files?.[0]?.id || null;
}

// 在輸出資料夾找或建立年度 Google Sheet
async function findOrCreateYearSheet(token, title) {
  const existingId = await findYearSheet(token, title);
  if (existingId) return existingId;

  // 直接用 Drive API 在 Shared Drive 建立，不經過個人空間（避免個人配額問題）
  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: title,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [SCHEDULE_OUTPUT_FOLDER_ID],
      }),
    }
  );
  const created = await createRes.json();
  if (!created.id) throw new Error(`建立年度 Sheet 失敗：${created.error?.message || JSON.stringify(created)}`);
  return created.id;
}

// 在指定 Google Sheet 新增或更新頁籤，寫入安排資料
async function writeScheduleTab(token, spreadsheetId, tabName, rows) {
  // 取得現有頁籤清單
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const meta = await metaRes.json();
  const existing = meta.sheets?.find(s => s.properties.title === tabName);

  if (existing) {
    // 清空現有頁籤
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabName)}:clear`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' }
    );
  } else {
    // 新增頁籤
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tabName } } }] }),
      }
    );
  }

  // 寫入標題列 + 資料
  const values = [['日期', '人員', '工作'], ...rows.map(r => [r.date, r.person, r.job])];
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabName)}!A1?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    }
  );
}
