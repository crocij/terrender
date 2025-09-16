import { Terrender, StandardInputHandler } from 'terrender-core';
import Chart from 'chart.js/auto';
import DollyCam from '../../common/DollyCam';
import * as twgl from 'twgl.js';

const vs = require('./shader/tile.vert');
const fs = require('./shader/tile.frag');

const vsFrustum = require('./shader/frustum.vert');
const fsFrustum = require('./shader/frustum.frag');

let localParams = {
    shouldRedraw: false,
    showLodAsColor: false,
    renderGeometry: false,
    renderKPatchLines: false,
    renderFlat: false,
    renderUniColor: false,
}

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
    let inputHandler = new StandardInputHandler(terrender);
    terrender.setUseDefaultProgram(false);
    let shaderProgram = twgl.createProgramInfo(gl, [vs, fs]);
    let shaderProgramFrustum = twgl.createProgramInfo(gl, [vsFrustum, fsFrustum]);
    let frustumVBO = undefined;

    let setShouldRedraw = () => {
        localParams.shouldRedraw = true;
        terrender.requestRender();
    }

    // Setup Config UI 
    let lodCheckbox = document.querySelector('#showLod')
    lodCheckbox.checked = terrender.getParameters().showLodAsColor;
    lodCheckbox.addEventListener('change', () => {
        localParams.showLodAsColor = lodCheckbox.checked;
        setShouldRedraw();
    })

    let renderGeometryCheckbox = document.querySelector('#renderGeometry')
    renderGeometryCheckbox.checked = terrender.getParameters().renderGeometry;
    renderGeometryCheckbox.addEventListener('change', () => {
        localParams.renderGeometry = renderGeometryCheckbox.checked;
        setShouldRedraw();
    })

    let renderKPatchLinesCheckbox = document.querySelector('#renderKPatchLines')
    renderKPatchLinesCheckbox.checked = terrender.getParameters().renderKPatchLines;
    renderKPatchLinesCheckbox.addEventListener('change', () => {
        localParams.renderKPatchLines = renderKPatchLinesCheckbox.checked;
        setShouldRedraw();
    });

    let renderFlatCheckbox = document.querySelector('#renderFlat')
    renderFlatCheckbox.checked = terrender.getParameters().renderFlat;
    renderFlatCheckbox.addEventListener('change', () => {
        localParams.renderFlat = renderFlatCheckbox.checked;
        setShouldRedraw();
    });

    let renderUniColorCheckbox = document.querySelector('#renderUniColor')
    renderUniColorCheckbox.checked = terrender.getParameters().renderUniColor;
    renderUniColorCheckbox.addEventListener('change', () => {
        localParams.renderUniColor = renderUniColorCheckbox.checked;
        setShouldRedraw();
    });

    let disableUpdateOnCamCheckbox = document.querySelector('#disableCamUpdate');
    disableUpdateOnCamCheckbox.checked = terrender.getParameters().disableUpdateOnCam;
    let createFrustumVBO = () => {
        if (disableUpdateOnCamCheckbox.checked) {
            let vertices = [
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [-1, -1, -1]), // Front Lower Left
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [-1, 1, -1]), // Front Upper Left
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [1, 1, -1]), // Front Upper Right
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [1, -1, -1]), // Front Lower Right
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [-1, -1, 1]), // Back Lower Left
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [-1, 1, 1]), // Back Upper Left
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [1, 1, 1]), // Back Upper Right
                ...twgl.m4.transformPoint(terrender.getCamera().inverseViewProjectionMatrix, [1, -1, 1]), // Back Lower Right
            ]

            let indices = new Uint32Array([
                0, 1,
                1, 2,
                2, 3,
                3, 0,

                0, 4,
                1, 5,
                2, 6,
                3, 7,

                4, 5,
                5, 6,
                6, 7,
                7, 5,
            ]);

            frustumVBO = twgl.createBufferInfoFromArrays(gl, {
                vPosition: vertices,
                indices: indices
            });
        } else {
            frustumVBO = undefined;
        }
    }
    disableUpdateOnCamCheckbox.addEventListener('change', () => {
        terrender.getParameters().setParam('disableUpdateOnCam', disableUpdateOnCamCheckbox.checked)
        createFrustumVBO();
    });

    let verticalExaggerationInput = document.querySelector('#verticalExaggeration');
    verticalExaggerationInput.value = terrender.getParameters().verticalExaggeration;
    verticalExaggerationInput.addEventListener('change', () => { terrender.getParameters().setParam('verticalExaggeration', verticalExaggerationInput.value) });

    let useDistanceMetricCheckbox = document.querySelector('#useDistanceMetric');
    useDistanceMetricCheckbox.checked = terrender.getParameters().useDistanceMetric;
    useDistanceMetricCheckbox.addEventListener('change', () => { terrender.getParameters().setParam('useDistanceMetric', useDistanceMetricCheckbox.checked) });

    let useGeomMetricCheckbox = document.querySelector('#useGeomMetric');
    useGeomMetricCheckbox.checked = terrender.getParameters().useGeomMetric;
    useGeomMetricCheckbox.addEventListener('change', () => { terrender.getParameters().setParam('useGeomMetric', useGeomMetricCheckbox.checked) });

    let useCullingMetricCheckbox = document.querySelector('#useCullingMetric');
    useCullingMetricCheckbox.checked = terrender.getParameters().useCullingMetric;
    useCullingMetricCheckbox.addEventListener('change', () => { terrender.getParameters().setParam('useCullingMetric', useCullingMetricCheckbox.checked) });

    let kPatchBaseDiv = document.querySelector('#kPatchBase');
    for (let i = (terrender.getParameters().tileSideLength - 1) / 2; i > 16; i = i / 2) {
        let option = document.createElement('option');
        option.value = i + 1;
        option.innerHTML = i + 1;
        if (i + 1 == terrender.getParameters().kPatchBase) {
            option.selected = true;
        }
        kPatchBaseDiv.appendChild(option);
    }
    kPatchBaseDiv.addEventListener('change', () => {
        terrender.getParameters().setParam('kPatchBase', kPatchBaseDiv.value);
    });


    let statsButton = document.querySelector('#writeStats');
    statsButton.addEventListener('click', () => {
        terrender.getTimer().writeAverageTimingsToConsole();
    });

    let maxLodDiv = document.querySelector('#maxLod');
    maxLodDiv.value = terrender.getParameters().currentLod;
    maxLodDiv.addEventListener('change', () => {
        let newVal = Number.parseInt(maxLodDiv.value);
        if (newVal >= 0 && newVal <= terrender.getParameters().maxLod) {
            terrender.getParameters().setParam('currentLod', newVal);
        } else {
            maxLodDiv.value = terrender.getParameters().currentLod;
        }
    });

    let errorThresholdDiv = document.querySelector('#errorThreshold');
    errorThresholdDiv.value = terrender.getParameters().errorThreshold;
    errorThresholdDiv.addEventListener('change', () => {
        let newVal = Number.parseFloat(errorThresholdDiv.value);
        if (newVal > 0.0) {
            terrender.getParameters().setParam('errorThreshold', errorThresholdDiv.value)
        } else {
            errorThresholdDiv.value = terrender.getParameters().errorThreshold;
        }
    });

    // Setup legal notice
    const legalNotice = config.legalNotice || '';
    const legalNoticeDiv = document.querySelector('#legalNotice');
    legalNoticeDiv.innerHTML = legalNotice;

    // Setup Info UI
    const fpsDiv = document.querySelector('#fps');
    const vertexCounterDiv = document.querySelector('#vertexCount');
    const loadingDiv = document.querySelector('#loadingSpinner');

    // Setup Chart UI
    const loadingChartDiv = document.querySelector('#loadingChart');
    let loadingChart = new Chart(loadingChartDiv, {
        type: 'bar',
        data: {
            labels: ['Height', 'Color'],
            datasets: [{
                label: '# of Textures currently loading',
                data: [0, 0],
                backgroundColor: [
                    'rgba(255, 99, 132, 0.2)',
                    'rgba(54, 162, 235, 0.2)',
                ],
                borderColor: [
                    'rgba(255, 99, 132, 1)',
                    'rgba(54, 162, 235, 1)',
                ],
                borderWidth: 1
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    min: 0,
                    max: 150,
                }
            }
        }
    });
    const ramUsageChartDiv = document.querySelector('#ramUsageChart');
    let ramUsageChart = new Chart(ramUsageChartDiv, {
        type: 'doughnut',
        data: {
            labels: ['Rendering', 'Cached on GPU', 'Cached in RAM'],
            datasets: [
                {
                    label: 'Composition of tiles currently in RAM',
                    data: [0, 0, 0],
                    backgroundColor: [
                        'green',
                        'yellow',
                        'red',
                    ]
                }
            ]
        }
    })

    const gpuUsageChartDiv = document.querySelector('#gpuUsageChart');
    let gpuUsageChart = new Chart(gpuUsageChartDiv, {
        type: 'doughnut',
        data: {
            labels: ['Rendering', 'Caching on GPU'],
            datasets: [
                {
                    label: 'Composition of tiles currently in GPU memory',
                    data: [0, 0],
                    backgroundColor: [
                        'green',
                        'yellow',
                    ]
                }
            ]
        }
    })

    let getBinNodeChartsLabels = () => {
        let binNodeCounter = terrender.getCounters().getBinNodeCounter().getCounters();
        return binNodeCounter.map((val, index) => index != binNodeCounter.length - 1 ? 'Lod: ' + index : 'Total: ');
    }

    const binNodesChartDiv = document.querySelector('#binNodesChart');
    let binNodesChart = new Chart(binNodesChartDiv, {
        type: 'bar',
        data: {
            labels: getBinNodeChartsLabels(),
            datasets: [{
                label: '# of bin nodes currently rendered',
                data: terrender.getCounters().getBinNodeCounter().getCounters(),
                borderWidth: 1,
                backgroundColor: [
                    'green',
                ]
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    min: 0,
                    max: 300,
                }
            }
        }
    });
    let prevBinNodeCountersLength = terrender.getCounters().getBinNodeCounter().getCounters().length;

    let getMblockChartsLabels = () => {
        let mblockCounter = terrender.getCounters().getMblockCounter().getCounters();
        return mblockCounter.map((val, index) => index != mblockCounter.length - 1 ? 'Lod: ' + index : 'Total: ');
    }

    const mBlocksChartDiv = document.querySelector('#mblocksChart');
    let mBlocksChart = new Chart(mBlocksChartDiv, {
        type: 'bar',
        data: {
            labels: getMblockChartsLabels(),
            datasets: [{
                label: '# of mBlocks currently rendered',
                data: terrender.getCounters().getMblockCounter().getCounters(),
                borderWidth: 1,
                backgroundColor: [
                    'green',
                ]
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    min: 0,
                    max: 150,
                }
            }
        }
    });

    // Add UI Buttons
    const chartContainer = document.querySelector('#chartContainer');
    const controlContainer = document.querySelector('#controlContainer');

    let showChartsButton = document.querySelector('#showCharts');
    showChartsButton.addEventListener('click', () => {
        if (chartContainer.style.visibility !== 'hidden') {
            chartContainer.style.visibility = 'hidden';
            showChartsButton.innerHTML = 'Show Statistics';
        } else {
            chartContainer.style.visibility = 'visible';
            showChartsButton.innerHTML = 'Hide Statistics';
        }
    });

    let showControlsButton = document.querySelector('#showControls');
    showControlsButton.addEventListener('click', () => {
        if (controlContainer.style.visibility !== 'hidden') {
            controlContainer.style.visibility = 'hidden';
            showControlsButton.innerHTML = 'Show Settings';
        } else {
            controlContainer.style.visibility = 'visible';
            showControlsButton.innerHTML = 'Hide Settings';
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

    // UI Updates
    let updateMemoryUsageCharts = () => {
        ramUsageChart.data.datasets[0].data = [
            terrender.getQuadTree().renderList.size,
            terrender.getQuadTree().onGPUList.size,
            terrender.getQuadTree().onRAMList.size,
        ];
        ramUsageChart.update();

        gpuUsageChart.data.datasets[0].data = [
            terrender.getQuadTree().renderList.size,
            terrender.getQuadTree().onGPUList.size,
        ]
        gpuUsageChart.update();

        if (terrender.getCounters().getBinNodeCounter().getCounters().length != prevBinNodeCountersLength) {
            prevBinNodeCountersLength = terrender.getCounters().getBinNodeCounter().getCounters().length;
            binNodesChart.data.labels = getBinNodeChartsLabels();
        }
        binNodesChart.data.datasets[0].data = terrender.getCounters().getBinNodeCounter().getCounters();
        binNodesChart.update();

        mBlocksChart.data.datasets[0].data = terrender.getCounters().getMblockCounter().getCounters();
        mBlocksChart.update();
    }

    terrender.setLoadingFinishedCallback(updateMemoryUsageCharts)
    terrender.setDrawCallback(() => {
        terrender.drawCustom((tile, patch, uniforms) => {
            uniforms.renderLod = localParams.showLodAsColor;
            uniforms.renderFlat = localParams.renderFlat;
            uniforms.renderUniColor = localParams.renderUniColor;
            uniforms.uniColor = tile.color;
            uniforms.lod = patch.lod;
            uniforms.maxLod = terrender.getParameters().maxBinLod;
            gl.useProgram(shaderProgram.program);

            let bufferInfo = tile.tileBufferInfo.getTypeKPatchBuffer(patch.type);
            let drawMode = gl.TRIANGLES;
            if (localParams.renderKPatchLines) {
                bufferInfo = tile.tileBufferInfo.getTypeKPatchLinesBuffer(patch.type);
                drawMode = gl.LINES;
            }
            if (localParams.renderGeometry) {
                bufferInfo = tile.tileBufferInfo.getTypeGeoBuffer(patch.type);
                drawMode = gl.LINE_LOOP;
            }
            twgl.setBuffersAndAttributes(gl, shaderProgram, bufferInfo);
            twgl.setUniforms(shaderProgram, uniforms);
            gl.drawElements(
                drawMode,
                bufferInfo.numElements,
                gl.UNSIGNED_INT,
                0
            );
        });

        if (frustumVBO) {
            gl.useProgram(shaderProgramFrustum.program);
            twgl.setBuffersAndAttributes(gl, shaderProgramFrustum, frustumVBO);
            gl.lineWidth(5)

            const uniforms = {
                vpMatrix: terrender.getCamera().viewProjectionMatrix,
            }

            twgl.setUniforms(shaderProgramFrustum, uniforms);
            gl.drawElements(
                gl.LINES,
                frustumVBO.numElements,
                gl.UNSIGNED_INT,
                0
            );
            gl.lineWidth(1);
        }
        localParams.shouldRedraw = false;
    });
    terrender.setShouldRedrawCallback(() => {
        let prevRedraw = localParams.shouldRedraw;
        localParams.shouldRedraw = false;
        return prevRedraw;
    });
    terrender.setRenderLoopCallback((didDraw, swapped) => {
        didDraw && dollyCam && dollyCam.start();
        dollyCam && dollyCam.advance(swapped);

        fpsDiv.innerHTML = 'FPS: ' + terrender.fps;
        vertexCounterDiv.innerHTML = 'Vertices: ' + terrender.getCounters().getVertexCounter().vertices.toLocaleString();
        loadingChart.data.datasets[0].data = [terrender.getLoadingState().currentlyLoading['height'], terrender.getLoadingState().currentlyLoading['color']];
        loadingChart.update();
        loadingDiv.style.visibility = !terrender.getLoadingState().isLoading() ? 'hidden' : 'visible';
    });

    terrender.start();
}

fetch('config').then(res => {
    res.json().then(config => mainFunction(config));
})