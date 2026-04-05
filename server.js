const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 3000;

// 本地 img 目录
const LOCAL_IMG = path.join(__dirname, 'img');
// 上级目录
const PARENT_DIR = path.join(__dirname, '..');

app.use(cors());

// 自定义静态文件处理，必须放在 express.static 之前
app.use('/img', (req, res, next) => {
    const filePath = decodeURIComponent(req.path);
    console.log('IMG request:', filePath);
    
    // 尝试本地 img 目录
    const localPath = path.join(LOCAL_IMG, filePath);
    if (fs.existsSync(localPath)) {
        return res.sendFile(localPath);
    }
    
    // 尝试上级目录
    const parentPath = path.join(PARENT_DIR, filePath);
    if (fs.existsSync(parentPath)) {
        return res.sendFile(parentPath);
    }
    
    next();
});

app.use(express.static('./'));

function getPreviewUrl(albumPath) {
    try {
        const files = fs.readdirSync(albumPath);
        const firstImage = files.find(f => /\.(jpg|jpeg|png|webp|gif)$/i.test(f));
        return firstImage || null;
    } catch(e) { return null; }
}

// 构建本地目录树（日期 -> 子相册）
function buildLocalTree() {
    const result = [];
    if (!fs.existsSync(LOCAL_IMG)) return result;
    
    const dates = fs.readdirSync(LOCAL_IMG);
    for (const date of dates) {
        const datePath = path.join(LOCAL_IMG, date);
        if (!fs.statSync(datePath).isDirectory()) continue;
        
        const albums = [];
        const subDirs = fs.readdirSync(datePath);
        for (const subDir of subDirs) {
            const subPath = path.join(datePath, subDir);
            if (!fs.statSync(subPath).isDirectory()) continue;
            
            const files = fs.readdirSync(subPath).filter(f => /\.(jpg|jpeg|png|webp|gif)$/i.test(f));
            if (files.length === 0) continue;
            
            const preview = getPreviewUrl(subPath);
            albums.push({
                name: subDir,
                path: date + '/' + subDir,
                imageCount: files.length,
                preview: preview ? `/img/${date}/${subDir}/${preview}` : null
            });
        }
        
        if (albums.length > 0) {
            const datePreview = albums[0].preview;
            result.push({
                date: date,
                preview: datePreview,
                albums: albums
            });
        }
    }
    return result;
}

// 构建上级目录树（分类 -> 子相册）
function buildParentTree() {
    const result = [];
    if (!fs.existsSync(PARENT_DIR)) return result;
    
    const items = fs.readdirSync(PARENT_DIR);
    for (const item of items) {
        if (item === 'sese') continue;
        
        const itemPath = path.join(PARENT_DIR, item);
        if (!fs.statSync(itemPath).isDirectory()) continue;
        
        const albums = [];
        const subItems = fs.readdirSync(itemPath);
        
        for (const sub of subItems) {
            const subPath = path.join(itemPath, sub);
            const stat = fs.statSync(subPath);
            
            if (stat.isDirectory()) {
                const files = fs.readdirSync(subPath).filter(f => /\.(jpg|jpeg|png|webp|gif)$/i.test(f));
                if (files.length === 0) continue;
                
                const preview = getPreviewUrl(subPath);
                albums.push({
                    name: sub,
                    path: item + '/' + sub,
                    imageCount: files.length,
                    preview: preview ? `/img/${item}/${sub}/${preview}` : null
                });
            }
        }
        
        if (albums.length > 0) {
            const datePreview = albums[0].preview;
            result.push({
                date: item,
                preview: datePreview,
                albums: albums
            });
        }
    }
    return result;
}

app.get('/api/directories', (req, res) => {
    const localDirs = buildLocalTree();
    const parentDirs = buildParentTree();
    
    const allDirs = [...parentDirs, ...localDirs];
    allDirs.sort((a, b) => a.date.localeCompare(b.date, 'zh-CN'));
    
    res.json({ directories: allDirs });
});

app.get('/api/random-previews', (req, res) => {
    const count = parseInt(req.query.count) || 10;
    const allPreviews = [];
    
    const localDirs = buildLocalTree();
    const parentDirs = buildParentTree();
    
    for (const dir of [...parentDirs, ...localDirs]) {
        dir.albums.forEach(album => {
            if (album.preview) allPreviews.push(album.preview);
        });
    }
    
    for (let i = allPreviews.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allPreviews[i], allPreviews[j]] = [allPreviews[j], allPreviews[i]];
    }
    
    res.json({ previews: allPreviews.slice(0, count) });
});

app.get('/api/images', (req, res) => {
    const dirPath = req.query.path;
    if (!dirPath) return res.status(400).json({ error: '缺少路径参数' });
    
    let fullDir = path.join(LOCAL_IMG, dirPath);
    if (!fs.existsSync(fullDir)) {
        fullDir = path.join(PARENT_DIR, dirPath);
    }
    
    if (!fs.existsSync(fullDir)) {
        return res.status(404).json({ error: '目录不存在' });
    }
    
    try {
        const files = fs.readdirSync(fullDir);
        const images = files.filter(f => /\.(jpg|jpeg|png|webp|gif)$/i.test(f));
        images.sort((a, b) => {
            const numA = parseInt(a);
            const numB = parseInt(b);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            return a.localeCompare(b);
        });
        const imageUrls = images.map(img => `/img/${dirPath}/${img}`);
        res.json({ images: imageUrls });
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`服务器已启动，请访问 http://localhost:${PORT}/gallery.html`);
    console.log(`扫描目录：${LOCAL_IMG}, ${PARENT_DIR}`);
});