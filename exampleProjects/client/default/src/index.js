import { Terrender, StandardInputHandler } from 'terrender-core';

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
    let isWebGL2 = true;
    if (!gl) {
        gl = canvas.getContext('webgl');
        isWebGL2 = false;
    }

    let terrender = new Terrender(gl, config, config.initialCamera);
    terrender.setUseDefaultProgram(true);
    let inputHandler = new StandardInputHandler(terrender);

    // Setup legal notice
    const legalNotice = config.legalNotice || '';
    const legalNoticeDiv = document.querySelector('#legalNotice');
    legalNoticeDiv.innerHTML = legalNotice;

    // Setup Info UI
    const loadingDiv = document.querySelector('#loadingSpinner');

    // Setup Chart UI    
    terrender.setRenderLoopCallback((didDraw, swapped) => {
        loadingDiv.style.visibility = !terrender.getLoadingState().isLoading() ? 'hidden' : 'visible';
    });

    terrender.start();
}

fetch('config').then(res => {
    res.json().then(config => mainFunction(config));
})