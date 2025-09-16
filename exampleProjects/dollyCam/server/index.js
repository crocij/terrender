const static = require('node-static');
const express = require('express');
const nconf = require('nconf');
const fs = require('fs');
const path = require('path');

const processClientConfig = require('./processClientConfig');

let configFile = process.argv[2] || './config.json';
nconf.file(configFile);

/**
 * Check if path relative or absolute, if relative prepend current directory
 * @param {string} basePath 
 */
const resolvePath = (basePath) => {
    if (!basePath) {
        return undefined;
    }

    if (path.isAbsolute(basePath)) {
        return basePath;
    } else {
        return path.normalize(path.join(__dirname, basePath));
    }
}

const hostname = nconf.get('server:hostname');
const port = nconf.get('server:port');
const heightAssetFolder = resolvePath(nconf.get('server:heightAssets'));
const textureAssetFolder = resolvePath(nconf.get('server:textureAssets'));
const rawCustomAssets = nconf.get('server:customAssets');

const geomErrorFolder = resolvePath(nconf.get('server:geomErrorFolder'));

const clientConfig = processClientConfig(nconf);

const app = express();
const staticServer = new static.Server('../client/public');

const handleHeightAsset = (req, res) => {
    let lod = Number.parseInt(req.params.lod);
    let x = Number.parseInt(req.params.xIndex);
    let y = Number.parseInt(req.params.yIndex);
    let fileType = '.' + clientConfig.heightFileType;
    let filePath = heightAssetFolder + '/' + lod + '/' + x + '/' + y + fileType;
    console.log(filePath)
    fs.promises.access(filePath).then(() => {
        res.sendFile(filePath);
    }).catch(() => {
        res.status(204);
        res.send('Height map not found for LOD: ' + lod + ' at ' + x + '/' + y);
    })
}
const customAssetMap = {};

if (Array.isArray(rawCustomAssets)) {
    rawCustomAssets.forEach(asset => {
        customAssetMap[asset.name] = asset;
    });
}



const handleTextureAsset = (req, res) => {
    let lod = Number.parseInt(req.params.lod);
    let x = Number.parseInt(req.params.xIndex);
    let y = Number.parseInt(req.params.yIndex);
    let fileType = '.' + clientConfig.colorFileType;
    let filePath = textureAssetFolder + '/' + lod + '/' + x + '/' + y + fileType;

    fs.promises.access(filePath).then(() => {
        res.sendFile(filePath);
    }).catch(() => {
        res.status(204);
        res.send('Texture not found for LOD: ' + lod + ' at ' + x + '/' + y)
    })

}

const handleCustomTextureAsset = (req, res, assetPath, fileType) => {
    let lod = Number.parseInt(req.params.lod);
    let x = Number.parseInt(req.params.xIndex);
    let y = Number.parseInt(req.params.yIndex);

    let filePath = `${assetPath}/${lod}/${x}/${y}.${fileType}`;

    fs.promises.access(filePath).then(() => {
        res.sendFile(filePath);
    }).catch(() => {
        res.status(204);
        res.send('Texture not found for LOD: ' + lod + ' at ' + x + '/' + y)
    })

}

app.get('/asset/:type/:lod/:xIndex/:yIndex', (req, res) => {
    const { type } = req.params;

    switch (type) {
        case 'height':
            handleHeightAsset(req, res);
            break;
        case 'color':
            handleTextureAsset(req, res);
            break;
        default:
            if (customAssetMap[type]) {
                const { path, fileType } = customAssetMap[type];
                handleCustomTextureAsset(req, res, path, fileType);
            } else {
                res.status(400).send('Unknown Asset Type: ' + type);
            }
    }
});



app.get('/geom/:lod/:kPatchBase', (req, res) => {
    if (!geomErrorFolder) {
        res.status(204);
        res.send('No geometric erros provided');
        return;
    }

    let filePath = geomErrorFolder + '/' + req.params.lod + '_' + req.params.kPatchBase + '.json';
    fs.promises.access(filePath).then(() => {
        res.sendFile(filePath);
    }).catch(() => {
        res.status(204);
        res.send('Geom Error not found for LOD: ' + req.params.lod + ' with kPatchBase: ' + req.params.kPatchBase);
    })
})

app.get('/config', (req, res) => {
    res.send(JSON.stringify(clientConfig));
    return;
})

app.get('/*', (req, res) => {
    staticServer.serve(req, res);
})

app.listen(port, hostname, () => {
    console.log('Server running at ' + hostname + ':' + port);
});