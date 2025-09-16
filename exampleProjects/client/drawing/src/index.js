import { Terrender, StandardInputHandler } from 'terrender-core';
import * as twgl from 'twgl.js';

import Drawing from '../../common/Drawing';
import DollyCam from '../../common/DollyCam';
import Buffers from '../../common/Buffers';

const vs = require('../../common/shaders/tileCombinedES300.vert');
const fs = require('../../common/shaders/tileCombinedES300.frag');

let mainFunction = (config) => {

    // FIX for ios devices regarding canvas height
    let resizeCallback = () => {
        let vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', vh + 'px');
    }

    window.addEventListener('resize', resizeCallback);
    resizeCallback();

    config.getGeomErrorSlug = (lod, kPatchBase) => 'geom/' + lod + '/' + kPatchBase;
    config.errorCallback = (err) => { console.error(err) };

    const canvas = document.querySelector("#webGl");
    let gl = canvas.getContext('webgl2');

    let terrender = new Terrender(gl, config, config.initialCamera);
    let inputHandler = new StandardInputHandler(terrender);
    let buffers = new Buffers(gl);
    terrender.setUseDefaultProgram(false);
    terrender.setEventBased(false);
    let shaderProgram = twgl.createProgramInfo(gl, [vs, fs]);


    // Setup Info UI
    const loadingDiv = document.querySelector('#loadingSpinner');

    // Setup legal notice
    const legalNotice = config.legalNotice || '';
    const legalNoticeDiv = document.querySelector('#legalNotice');
    legalNoticeDiv.innerHTML = legalNotice;

    // Setup line drawing
    const drawing = new Drawing(terrender, buffers);

    // Add UI Buttons
    let drawingConfigContainerDiv = document.querySelector('#drawingContainer');
    let enableDrawingButton = document.querySelector('#enableDrawing');
    enableDrawingButton.addEventListener('click', () => {
        inputHandler.setActive(!inputHandler.isActive());
        drawing.setActive(!drawing.isActive);
        drawingConfigContainerDiv.style.visibility = drawing.isActive ? 'visible' : 'hidden';
        if (drawing.isActive) {
            enableDrawingButton.innerHTML = 'Disable Drawing';
        } else {
            enableDrawingButton.innerHTML = 'Enable Drawing';
        }
    });

    let topDownModeButton = document.querySelector('#topDownMode');
    topDownModeButton.addEventListener('click', () => {
        inputHandler.setTopDownMode(!inputHandler.isTopDownMode());
        if (inputHandler.isTopDownMode()) {
            topDownModeButton.innerHTML = 'Disable Top Down Mode';
        } else {
            topDownModeButton.innerHTML = 'Enable Top Down Mode';
        }
    })

    // Dolly Cam
    let dollyCam;
    if (config.dollyCam && config.dollyCam.length > 0) {
        dollyCam = new DollyCam(terrender, config.dollyCam);
    }


    terrender.setRenderLoopCallback((didDraw, swapped) => {
        didDraw && dollyCam && dollyCam.start();
        dollyCam && dollyCam.advance(swapped);

        loadingDiv.style.visibility = !terrender.getLoadingState().isLoading() ? 'hidden' : 'visible';

        // Cam does not update but maybe lines change -> redraw lines
        if (drawing.isActive && drawing.hasChanged() && !didDraw) {
            drawing.renderResult();
        }
    });

    terrender.setDrawCallback(() => {
        buffers.createBuffers();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffers.getRenderTarget());
        gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
        terrender.drawCustom((tile, patch, uniforms) => {
            gl.useProgram(shaderProgram.program);

            let bufferInfo = tile.tileBufferInfo.getTypeKPatchBuffer(patch.type);
            let drawMode = gl.TRIANGLES;
            twgl.setBuffersAndAttributes(gl, shaderProgram, bufferInfo);

            twgl.setUniforms(shaderProgram, uniforms);
            gl.drawElements(
                drawMode,
                bufferInfo.numElements,
                gl.UNSIGNED_INT,
                0
            );
        });

        drawing.renderResult();
    });

    terrender.start();
}

fetch('config').then(res => {
    res.json().then(config => mainFunction(config));
})