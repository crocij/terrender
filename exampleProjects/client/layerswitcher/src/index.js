import { Terrender, StandardInputHandler } from 'terrender-core';
import * as twgl from 'twgl.js';
const vs = require('../../common/shaders/tileCombinedES300.vert');
const fs = require('../../common/shaders/tileCombinedES300-normals.frag');

let mainFunction = (config) => {

    // FIX for ios devices regarding canvas height
    let resizeCallback = () => {
        let vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', vh + 'px');
    }

    window.addEventListener('resize', resizeCallback);
    resizeCallback();


    let selectedTextureType = 'color';

    document.getElementById('texture-selection').addEventListener('change', function (event) {
        if (event.target.type === 'radio' && event.target.checked) {
            selectedTextureType = event.target.dataset.texture;
            terrender.render();
        }
    });

    let selectedHeightType = 'height';

    document.getElementById('height-selection').addEventListener('change', function (event) {
        if (event.target.type === 'radio' && event.target.checked) {
            selectedHeightType = event.target.dataset.height;
            terrender.render();
        }
    });

    let showSlope = false;
    document.getElementById('normals').addEventListener('change', function (event) {
        showSlope = event.target.checked;
        terrender.render();
    });

    config.getGeomErrorSlug = (lod, kPatchBase) => 'geom/' + lod + '/' + kPatchBase;
    config.errorCallback = (err) => { console.error(err) };

    const canvas = document.querySelector("#webGl");
    let gl = canvas.getContext('webgl2');
    let isWebGL2 = true;
    if (!gl) {
        gl = canvas.getContext('webgl');
        isWebGL2 = false;
    }

    config.sources = {
        height: {
            name: 'height',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/height/' + lod + '/' + xIndex + '/' + yIndex) },
            isPNG: true,
            customTextureConfig: {
                minMag: gl.NEAREST,
            }
        },
        heighttif: {
            name: 'heighttif',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/heighttif/' + lod + '/' + xIndex + '/' + yIndex) },
            isTiff: true,
            customTextureConfig: {
                minMag: gl.NEAREST,
            },
        },
        color: {
            name: 'color',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/color/' + lod + '/' + xIndex + '/' + yIndex) },
            isTiff: false,
            customTextureConfig: {
                minMag: gl.LINEAR,
            },
        },
        tif: {
            name: 'tif',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/tif/' + lod + '/' + xIndex + '/' + yIndex) },
            isTiff: true,
            customTextureConfig: {
                minMag: gl.LINEAR,
            },
        },
        jpeg: {
            name: 'jpeg',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/jpeg/' + lod + '/' + xIndex + '/' + yIndex) },
        },
        normals: {
            name: 'normals',
            textureSourceCallback: (lod, xIndex, yIndex) => { return ('asset/normals/' + lod + '/' + xIndex + '/' + yIndex) },
            isTiff: true,
            customTextureConfig: {
                minMag: gl.NEAREST,
            },
        },
    };

    let terrender = new Terrender(gl, config, config.initialCamera);
    terrender.setUseDefaultProgram(true);
    new StandardInputHandler(terrender);

    let shaderProgram = twgl.createProgramInfo(gl, [vs, fs]);


    // Setup legal notice
    const legalNotice = config.legalNotice || '';
    const legalNoticeDiv = document.querySelector('#legalNotice');
    legalNoticeDiv.innerHTML = legalNotice;

    // Setup Info UI
    const loadingDiv = document.querySelector('#loadingSpinner');

    // Setup Chart UI    
    terrender.setRenderLoopCallback((didDraw, swapped) => {
        loadingDiv.style.visibility = !terrender.getLoadingState().currentlyLoadingHeight && !terrender.getLoadingState().currentlyLoadingColor ? 'hidden' : 'visible';
    });

    terrender.setDrawCallback(() => {
        gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);


        terrender.drawCustom((tile, patch, uniforms) => {

            let bufferInfo = tile.tileBufferInfo.getTypeKPatchBuffer(patch.type);

            uniforms.colorTexture = tile.sources[selectedTextureType].texture || {};
            uniforms.heightTexture = tile.sources[selectedHeightType].texture || {};
            uniforms.normalsTexture = tile.sources['normals'].texture || {};
            uniforms.showSlope = showSlope;

            gl.useProgram(shaderProgram.program);

            twgl.setBuffersAndAttributes(gl, shaderProgram, bufferInfo);
            twgl.setUniforms(shaderProgram, uniforms);
            gl.drawElements(
                gl.TRIANGLES,
                bufferInfo.numElements,
                gl.UNSIGNED_INT,
                0
            );

        });

    })

    terrender.start();
}

fetch('config').then(res => {
    res.json().then(config => mainFunction(config));
})