import * as twgl from 'twgl.js';
import BinTree from './BinTree/BinTree';
import Quadtree from './Quadtree/Quadtree';
import Camera from './Utils/Camera';
import Parameters from './Utils/Parameters';
import LoadingState from './Utils/LoadingState';
import Timer from './Utils/Timer';
import Counters from './Utils/Counters';
import StandardInputHandler from './inputHandlers/StandardInputHandler';
import tileFs from './shaders/tileES300.frag';
import tileVs from './shaders/tileES300.vert';

class Terrender {
    #counters;
    #loadingState;
    #timer;

    #gl;
    #isWebGL2;
    #camera;
    #quadTree
    #binTree;

    #parameters;
    #defaultShaderProgram;

    #useDefault = true;
    #eventBased = true;
    #renderRequested = false;

    /**
     * 
     * @param {HTMLCanvasElement} canvas
     * @param {WebGLRenderingContext} gl
     * @param {object} parameters
     * @param {object} initCamera Initial Camera settings
     */
    constructor(gl, parameters = {}, initCamera) {
        twgl.setDefaults({ textureColor: [0, 0, 0, 1] });
        this.initCameraParameters = initCamera;

        this.#gl = gl;
        this.#gl.enable(this.#gl.DEPTH_TEST);
        this.#isWebGL2 = twgl.isWebGL2(gl);
        this.#parameters = new Parameters(this, parameters);
        this.#timer = new Timer();
        this.#counters = new Counters(this.#parameters);
        this.#loadingState = new LoadingState(this.#timer, () => this.requestRender());
        this.ready = false;
        this.#defaultShaderProgram = twgl.createProgramInfo(gl, [tileVs, tileFs]);

        this.createTimers();
        this.setupCamera();
        this.createAndInitializeDataStructures();
    }

    getCounters = () => {
        return this.#counters;
    }

    isWebGL2 = () => {
        return this.#isWebGL2;
    }

    /**
     * 
     * @returns {LoadingState}
     */
    getLoadingState = () => {
        return this.#loadingState;
    }

    /**
     * 
     * @returns {Quadtree}
     */
    getQuadTree = () => {
        return this.#quadTree;
    }

    /**
     * 
     * @returns {Parameters}
     */
    getParameters = () => {
        return this.#parameters;
    }

    /**
     * 
     * @returns {Timer}
     */
    getTimer = () => {
        return this.#timer;
    }

    /**
     * 
     * @returns {Camera}
     */
    getCamera = () => {
        return this.#camera;
    }

    getGl = () => {
        return this.#gl;
    }

    /**
     * Set whether the included default shader should be used for rendering the terrain
     * @param {Boolean} value 
     */
    setUseDefaultProgram = (value) => {
        this.#useDefault = value;
    }

    drawCustom = (method) => {
        this.#counters.getVertexCounter().resetVertices();
        this.#counters.getBinNodeCounter().reset();
        this.#counters.getMblockCounter().reset();

        this.#quadTree.drawCustom(method, this.#camera)
    }

    drawDefault = () => {
        this.drawCustom((tile, patch, uniforms) => {
            let bufferInfo = tile.tileBufferInfo.getTypeKPatchBuffer(patch.type);
            this.#gl.useProgram(this.#defaultShaderProgram.program);
            twgl.setBuffersAndAttributes(this.#gl, this.#defaultShaderProgram, bufferInfo);
            twgl.setUniforms(this.#defaultShaderProgram, uniforms);
            this.#gl.drawElements(
                this.#gl.TRIANGLES,
                bufferInfo.numElements,
                this.#gl.UNSIGNED_INT,
                0
            );
        })
    }

    createTimers = () => {
        this.binTreeUpdateTimer = this.#timer.addTimer('binTreeUpdate', 'BinTree Updates');
        this.quadtreeLoadTimer = this.#timer.addTimer('quadtreeLoad', 'Quadtree Load');
        this.quadtreeUnloadTimer = this.#timer.addTimer('quadtreeUnload', 'Quadtree Unload');
        this.drawTimer = this.#timer.addTimer('draw', 'Drawing');
        this.fpsTimer = this.#timer.addTimer('fps', 'FPS');
    }

    createAndInitializeDataStructures = async () => {
        this.#quadTree = new Quadtree(this, this.#parameters.boundaries, this.#parameters.xStart, this.#parameters.yStart);
        this.#binTree = new BinTree(this, this.#quadTree, this.#parameters.boundaries);
    }

    reloadGeomError = async () => {
        this.loadingGeomError = true;
        if (this.#parameters.useGeomMetric && typeof this.#parameters.getGeomErrorSlug === 'function') {
            let response = await fetch(this.#parameters.getGeomErrorSlug(this.#parameters.currentLod, this.#parameters.kPatchBase));
            if (response.status == 200) {
                let geomErrorTree = await response.json()
                this.#binTree.setGeomErrorTree(geomErrorTree);
            } else {
                this.#binTree.setGeomErrorTree(undefined);
            }
        }
        this.loadingGeomError = false;
        this.ready = true;
    }

    setupCamera = () => {
        this.initCameraParameters = Object.assign({
            pos: [
                (this.#parameters.boundaries[0] + this.#parameters.boundaries[2]) / 2,
                this.#parameters.boundaries[1],
                this.#parameters.estMaxHeight * this.#parameters.heightScaling * 2
            ],
            target: [
                (this.#parameters.boundaries[0] + this.#parameters.boundaries[2]) / 2,
                (this.#parameters.boundaries[1] + this.#parameters.boundaries[3]) / 2,
                0
            ],
            up: [0, 0, 1]
        }, this.initCameraParameters)
        

        this.#camera = new Camera(
            this,
            this.initCameraParameters.pos,
            this.initCameraParameters.target,
            this.initCameraParameters.up,
            this.initCameraParameters.fov,
        );
    }

    start = () => {
        this.prevTime = Date.now();
        twgl.resizeCanvasToDisplaySize(this.#gl.canvas);
        this.prevCanvasWidth = this.#gl.canvas.width;
        this.prevCanvasHeight = this.#gl.canvas.height;
        this.#gl.viewport(0, 0, this.prevCanvasWidth, this.prevCanvasHeight);
        this.#camera.calculateMatrices();
        this.running = true;
        this.reloadGeomError().then(() => {
            this.binTreeUpdateTimer.measureTime(this.#binTree.update, this.#camera);
            this.quadtreeLoadTimer.measureTime(this.#quadTree.loadData);
        })
        requestAnimationFrame(this.renderLoop);
    }

    render = () => {
        let startTime = Date.now();
        this.#useDefault && this.drawDefault();
        this.drawCallback && this.drawCallback();
        this.drawTimer.addManualMeasurement(Date.now() - startTime);
    }

    /**
     * Callback executed when the datastructures (BinTree and Quadtree) are updated
     * @param {Function} func 
     */
    setDataStructureUpdateCallback = (func) => {
        this.dataStructureUpdateCallback = func;
    }

    /**
     * Callback executed when the camera changes/redraws
     * @param {Function} func 
     */
    setCamUpdateCallback = (func) => {
        this.camUpdateCallback = func;
    }

    /**
     * Callback executed at the end of every render loop
     * @param {Function} func 
     */
    setRenderLoopCallback = (func) => {
        this.renderLoopCallback = func;
    }

    /**
     * Callback executes everytime a frame has been drawn
     * @param {Function} func 
     */
    setDrawCallback = (func) => {
        this.drawCallback = func;
    }

    /**
     * Callback executed when a loading cycle finished, e.g. when the new list of mblocks to render is rendered and the caches are updated
     * @param {Function} func 
     */
    setLoadingFinishedCallback = (func) => {
        this.loadingFinishedCallback = func;
    }

    /**
     * Callback that is executed every render loop to evaluate whether the scene should be redrawn or not, should return a boolean
     * @param {Function} func 
     */
    setShouldRedrawCallback = (func) => {
        this.redrawCallback = func;
    }

    setEventBased = (val) => {
        this.#eventBased = val;
        requestAnimationFrame(this.renderLoop);
    }

    requestRender = () => {
        this.#eventBased && !this.#renderRequested && requestAnimationFrame(this.renderLoop);
        this.#renderRequested = true;
    }

    renderLoop = (time) => {
        if (!this.running) {
            return;
        }

        let didDraw = false;

        if (!this.ready) {
            requestAnimationFrame(this.renderLoop);
            return;
        }

        if (this.#parameters.shouldReloadGeomError()) {
            this.reloadGeomError();
            requestAnimationFrame(this.renderLoop);
            return;
        }

        let canvasSizeHasChanged = false;
        let swapped = false;
        let cameraHasChanged = this.#camera.hasChanged();

        // Next mblock tree ready
        if (this.#loadingState.hasChanged() && !this.#loadingState.isLoading()) {
            this.#quadTree.swapLists();
            this.quadtreeUnloadTimer.measureTime(this.#quadTree.cleanUpUnusedData);
            swapped = true;
        }

        if (this.prevCanvasWidth !== this.#gl.canvas.clientWidth || this.prevCanvasHeight !== this.#gl.canvas.clientHeight) {
            this.prevCanvasWidth = this.#gl.canvas.clientWidth;
            this.prevCanvasHeight = this.#gl.canvas.clientHeight;
            twgl.resizeCanvasToDisplaySize(this.#gl.canvas);
            this.#gl.viewport(0, 0, this.prevCanvasWidth, this.prevCanvasHeight);
            this.#camera.calculateMatrices();
            canvasSizeHasChanged = true;
        }
        if (!this.loadingGeomError && ((this.#camera.shouldUpdate() && !this.#parameters.disableUpdateOnCam) || this.#parameters.shouldRecalculate())) {
            if (this.#parameters.shouldResetBintree()) {
                this.#binTree.clear();
            }

            this.binTreeUpdateTimer.measureTime(this.#binTree.update, this.#camera, cameraHasChanged);
            this.quadtreeLoadTimer.measureTime(this.#quadTree.loadData);

            // It is possible, that no textures had to be reloaded -> then can also swap
            if (!this.#loadingState.isLoading()) {
                this.#quadTree.swapLists();
                this.quadtreeUnloadTimer.measureTime(this.#quadTree.cleanUpUnusedData);
                swapped = true;
            }

            this.dataStructureUpdateCallback && this.dataStructureUpdateCallback();
        }
        if (cameraHasChanged || swapped || this.#renderRequested || this.#parameters.shouldRedraw() || canvasSizeHasChanged || (this.redrawCallback && this.redrawCallback())) {
            didDraw = true;
            this.render();
            this.camUpdateCallback && this.camUpdateCallback();
        }
        let timeDiff = time - this.prevTime;

        timeDiff /= 1000;

        this.fps = Math.round(1 / timeDiff);
        this.prevTime = time;

        if (swapped) {
            this.loadingFinishedCallback && this.loadingFinishedCallback();

            if (this.#parameters.dynamicBinTreeUpdate) {
                this.binTreeUpdateTimer.measureTime(this.#binTree.update, this.#camera, cameraHasChanged);
                this.quadtreeLoadTimer.measureTime(this.#quadTree.loadData);
            }
        }

        if (didDraw) {
            this.fpsTimer.addManualMeasurement(this.fps);
        }
        this.renderLoopCallback && this.renderLoopCallback(didDraw, swapped);
        this.#renderRequested = false;
        !this.#eventBased && requestAnimationFrame(this.renderLoop);
    }
}

export {Terrender, StandardInputHandler};