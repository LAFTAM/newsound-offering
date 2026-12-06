import { put, list } from '@vercel/blob';

const CONFIG_BLOB_PATH = 'church-offering/config.json';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: CONFIG_BLOB_PATH });
      if (!blobs || blobs.length === 0) {
        return res.status(404).json({ message: 'No remote config yet' });
      }
      const latestBlob = blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))[0];
      const response = await fetch(`${latestBlob.url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) {
        return res.status(404).json({ message: 'Failed to fetch blob' });
      }
      const data = await response.json();
      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const { adminId, adminPin, config } = req.body || {};
      if (!config || !config.accounts) {
        return res.status(400).json({ error: '잘못된 설정 데이터입니다.' });
      }

      let currentPin = '1234';
      const { blobs } = await list({ prefix: CONFIG_BLOB_PATH });
      if (blobs && blobs.length > 0) {
        const latestBlob = blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))[0];
        const prevRes = await fetch(`${latestBlob.url}?t=${Date.now()}`, { cache: 'no-store' });
        if (prevRes.ok) {
          const prevData = await prevRes.json();
          if (prevData.adminPin) currentPin = prevData.adminPin;
        }
      }

      if (adminId !== 'newsound' || adminPin !== currentPin) {
        return res.status(401).json({ error: '관리자 인증 정보가 일치하지 않습니다.' });
      }

      const blob = await put(CONFIG_BLOB_PATH, JSON.stringify(config), {
        access: 'public',
        addRandomSuffix: false,
        contentType: 'application/json'
      });

      return res.status(200).json({ success: true, url: blob.url });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel Blob Sync Error:', error);
    return res.status(500).json({ error: error.message || 'Server error' });
  }
}