import * as twgl from 'twgl.js';
const m4 = twgl.m4;
const v3 = twgl.v3;

import TileBufferInfo from './TileBufferInfo.js';
import GradientTexture from './GradientTexture.js';
import Parameters from '../Utils/Parameters.js';

import { createTiffTextureConfig, createPngIOSConfig } from '../Utils/TextureOptionsUtils.js';


class WorkerQueue {
    constructor(workerSrc, nrWorkers, terrender) {
        this.workers = [];
        for (let i = 0; i < nrWorkers; i++) {
            this.workers.push({
                worker: new Worker(workerSrc),
                locked: false,
            })
        }
        this.queue = [];
        this.counter = terrender.getCounters().getGenericCounter(workerSrc);
    }

    addToQueue = (responseBuffer) => {
        return new Promise((resolve, reject) => {
            this.queue.push({
                responseBuffer: responseBuffer,
                resolve: resolve,
                reject: reject,
            });
            this.startNext()
        });
    }

    startNext = () => {
        for (let i = 0; i < this.workers.length && this.queue.length > 0; i++) {
            if (!this.workers[i].locked) {
                this.workers[i].locked = true;
                this.counter.add();
                let next = this.queue.shift();
                this.workers[i].worker.onmessage = (e) => {
                    next.resolve(e.data);
                    this.counter.subtract();
                    this.workers[i].locked = false;
                    this.startNext();
                }
                this.workers[i].worker.postMessage(next.responseBuffer, [next.responseBuffer]);
            }
        }
    }
}

class WorkerCreator {
    constructor() {
        this.initialized = false;
        this.workerQueuePNG = undefined;
        this.workerQueueTiff = undefined;
    }

    /**
     * 
     * @param {Parameters} parameters 
     */
    createWorkers = (parameters, terrender) => {
        if (this.initialized) {
            return;
        }

        this.initialized = true;
        let nrWorkerQueues = 0;

        const hasTiff = Object.values(parameters.sources).some(source => source.isTiff);
        const isWebGL2orIOS = terrender.isWebGL2() || parameters.isIOS;

        if (hasTiff) {
            nrWorkerQueues++;
        }

        if (isWebGL2orIOS) {
            nrWorkerQueues++;
        }

        if (nrWorkerQueues == 0) {
            return;
        }

        let sizeWorkerQueue = navigator.hardwareConcurrency ? Math.max(Math.floor((navigator.hardwareConcurrency - 1) / nrWorkerQueues), 2) : Math.max(Math.floor(4 / nrWorkerQueues), 2);
        if (hasTiff) {
            this.workerQueueTiff = new WorkerQueue('workerBundleTiff.js', sizeWorkerQueue, terrender);
        }

        if (isWebGL2orIOS) {
            this.workerQueuePNG = new WorkerQueue('workerBundlePng.js', sizeWorkerQueue, terrender);
        }
    }
}

const workerCreator = new WorkerCreator();

class Tile {

    /**
     * @constructor
     * @param {Number} lod 
     * @param {Number} xIndex 
     * @param {Number} yIndex 
     * @param {Terrender} terrender 
     */
    constructor(lod, xIndex, yIndex, terrender) {
        if (!workerCreator.initialized) {
            workerCreator.createWorkers(terrender.getParameters(), terrender);
        }
        this.tileBufferInfo = TileBufferInfo.getTileBufferInfo(terrender, 257, 257, 1.0);
        this.gradientTexture = GradientTexture.getGradientTexture(terrender.getGl());
        this.loadingState = terrender.getLoadingState();
        this.tileBufferInfo.createBufferInfo(terrender.getGl());
        this.gl = terrender.getGl();
        this.terrender = terrender;
        this.lod = lod;
        this.xIndex = xIndex;
        this.yIndex = yIndex;

        // The sideLength in the object space, we need it later in the shaders to scale the height
        this.sideLengthOS = 1.0;

        this.modelMatrix = m4.identity();

        this.color = [Math.random(), Math.random(), Math.random(), 1];
        // this.color = [0, 0, 0, 1]

        const tmpSources = terrender.getParameters().sources;
        this.sources = Object.keys(tmpSources).reduce((acc, key) => {
            acc[key] = {
                ...tmpSources[key],
                textureSource: tmpSources[key].textureSourceCallback(lod, xIndex, yIndex),
            };
            return acc;
        }, {});
    }

    /**
     * Start loading the height and color texture if not already available / loading
     */
    loadTextures = () => {

        Object.keys(this.sources).forEach(key => {
            if ((this.sources[key].texture === undefined) && !this.sources[key].isLoading) {
                this.loadGeneralTexture(key);
            }
        })
    }

    /**
     * Returns true if the tile is ready to be rendered
     * @returns {boolean}
     */
    isReady = () => {
        return !Object.keys(this.sources).some(key => {
            if ((this.sources[key].texture === undefined) && !this.sources[key].isLoading) {
                return false;
            }
        })
    }

    isTextureReady = (textureName) => {
        return this.sources[textureName]?.texture || this.sources[textureName]?.noTexture || this.sources[textureName]?.isLoading;
    }

    /**
     * Returns true if height data is ready
     * @returns {boolean}
     */
    isHeightReady = () => {
        return 'height' in this.sources ? this.isTextureReady('height') : this.isTextureReady(Object.keys(this.sources)[0]);
    }

    /**
     * Returns true if color data is ready
     * @returns {boolean}
     */
    isColorReady = () => {
        return this.isTextureReady('color');
    }

    /**
     * Returns the height raw data if given (e.g. when using WebGL2 or WebGL with tif or Webgl with PNG and iOS)
     * @returns {Int8Array|Float32Array}
     */
    getHeightData = () => {
        return Object.values(this.sources).find((source) => source.isHeightTexture)?.rawData;
    }

    getTextureData = (name) => {
        return this.sources[name]?.rawData;
    }


    loadGeneralTexture = (textureName) => {
        if (!this.sources[textureName]) return;

        if (this.sources[textureName]?.noTexture) {
            this.sources[textureName].texture = {};
            return;
        }
        if (this.sources[textureName].isTiff) {
            this.loadingState.registerStart(textureName);

            this.loadGeneralTiff(textureName).then(() => {
                this.loadingState.registerFinish(textureName);
                this.sources[textureName].isLoading = false;
            }).catch(err => {
                console.error(err);
                this.loadingState.registerFinish(textureName);
                this.sources[textureName].isLoading = false;

                // TODO: For now just set no data if error occurs during loading
                this.sources[textureName].texture = {};
                this.sources[textureName].noTexture = true;

                this.terrender.getParameters().errorCallback(err, `Loading ${textureName} Failed`);
            });

        }
        else if (
            (this.sources[textureName].isPNG && (this.sources[textureName].nrOfChannels !== 4 || this.terrender.getParameters().isIOS))
        ) {
            // https://bugs.webkit.org/show_bug.cgi?id=165297
            this.loadingState.registerStart(textureName);
            this.loadGeneralPngIOS(textureName).then(res => {
                this.loadingState.registerFinish(textureName);
                this.sources[textureName].isLoading = false;
            }).catch(err => {
                this.loadingState.registerFinish(textureName);
                this.sources[textureName].isLoading = false;
                this.terrender.getParameters().errorCallback(err, 'Loading Height Failed');
            });
        }
        else {
            this.loadGeneralPng(textureName);
        }
    }

    loadGeneralPng = (textureName) => {
        this.sources[textureName].isLoading = true;
        this.loadingState.registerStart(textureName);

        const textureOptions = {
            src: this.sources[textureName].texElem || this.sources[textureName].textureSource,
            wrap: this.gl.CLAMP_TO_EDGE,
        }

        if (this.sources[textureName].isHeightTexture) {
            textureOptions.minMag = this.gl.NEAREST;
        }

        this.sources[textureName].texture = twgl.createTexture(this.gl, textureOptions, (err, tex, source) => {
            if (!err) {
                this.sources[textureName].texElem = source;
            } else {
                this.terrender.getParameters().errorCallback(err, `Loading ${textureName} Failed`);
                this.sources[textureName].noTexture = true;
            }
            this.sources[textureName].isLoading = false;
            this.loadingState.registerFinish(textureName);
        });

        // Callback above is only called if src is an URL/Remote
        if (this.sources[textureName].texElem) {
            this.sources[textureName].isLoading = false;
            this.loadingState.registerFinish(textureName);
        }
    }

    loadGeneralTiff = async (textureName) => {
        if (this.sources[textureName].noTexture) {
            return true;
        }

        this.sources[textureName].isLoading = true;

        if (!this.sources[textureName].rawData) {

            let response = await fetch(this.sources[textureName].textureSource);

            if (response.status == 204) {
                this.sources[textureName].isLoading = false;
                this.sources[textureName].noTexture = true;
                this.sources[textureName].texture = {};
                return true;
            }

            const arrayBuffer = await response.arrayBuffer();
            const rasterResponse = await workerCreator.workerQueueTiff.addToQueue(arrayBuffer);

            const { buffer, meta } = rasterResponse;

            let rasters;
            switch (meta.type) {
                case 'Uint16Array':
                    rasters = new Uint16Array(buffer);
                    break;
                case 'Uint8Array':
                    rasters = new Uint8Array(buffer);
                    break;
                case 'Float32Array':
                    rasters = new Float32Array(buffer);
                    break;
                default:
                    console.warn(`Unknown type ${meta.type}, defaulting to Uint8Array`);
                    rasters = new Uint8Array(buffer);
                    break;
                // any other types?
            }

            this.sources[textureName].rawData = rasters;
            this.sources[textureName].rasterWidth = meta.width;
            this.sources[textureName].rasterHeight = meta.height;

            const baseTextureOptions = {
                src: this.sources[textureName].rawData,
                width: this.sources[textureName].rasterWidth,
                height: this.sources[textureName].rasterHeight,
            }

            let textureConfig = createTiffTextureConfig({ baseTextureOptions, numberOfChannels: meta.numberOfChannels, type: meta.type }, this.gl, this.terrender.isWebGL2());

            textureConfig = { ...textureConfig, ...this.sources[textureName].customTextureConfig };
            this.sources[textureName].customTextureConfig = textureConfig;
            this.sources[textureName].texture = twgl.createTexture(this.gl, textureConfig, (err) => console.error(err));
            return true;
        }

        this.sources[textureName].texture = twgl.createTexture(this.gl, this.sources[textureName].customTextureConfig, (err) => console.error(err));

    }

    loadGeneralPngIOS = async (textureName) => {
        if (this.sources[textureName].noTexture) {
            return true;
        }

        this.sources[textureName].isLoading = true;

        if (!this.sources[textureName].rawData) {
            let response = await fetch(this.sources[textureName].textureSource);

            if (response.status == 204) {
                this.sources[textureName].isLoading = false;
                this.sources[textureName].noTexture = true;
                return true;
            }

            const arrayBuffer = await response.arrayBuffer();

            let rawData = await workerCreator.workerQueuePNG.addToQueue(arrayBuffer);
            switch (this.sources[textureName].dataType) {
                case 'Uint16Array':
                    rawData = new Uint16Array(rawData);
                    break;
                case 'Uint8Array':
                    rawData = new Uint8Array(rawData);
                    break;
                case 'Float32Array':
                    rawData = new Float32Array(rawData);
                    break;
                default:
                    console.warn(`Unknown type ${this.sources[textureName].dataType}, defaulting to Uint8Array`);
                    rawData = new Uint8Array(rawData);
                    break;
                // any other types?
            }

            this.sources[textureName].rawData = rawData;
            this.sources[textureName].rasterHeight = Math.sqrt(this.sources[textureName].rawData.length / this.sources[textureName].nrOfChannels);
            this.sources[textureName].rasterWidth = this.sources[textureName].rasterHeight;

            if (!this.terrender.isWebGL2()) {
                this.sources[textureName].rawData = new Uint8Array(this.sources[textureName].rawData.buffer);
            }
        }

        const baseTextureOptions = {
            src: this.sources[textureName].rawData,
            width: this.sources[textureName].rasterWidth,
            height: this.sources[textureName].rasterHeight,

        }

        let textureConfig = createPngIOSConfig(baseTextureOptions, this.gl, this.terrender.isWebGL2());
        textureConfig = { ...textureConfig, ...this.sources[textureName].customTextureConfig };

        if (this.terrender.isWebGL2()) {
            this.sources[textureName].texture = twgl.createTexture(this.gl, textureConfig, (err) => console.error(err));
        } else {
            this.sources[textureName].texture = twgl.createTexture(this.gl, textureConfig, (err) => console.error(err));
        }
        return true;
    }

    /**
     * Unload the color and height texture
     */
    unloadTextures = () => {
        Object.keys(this.sources).forEach(key => {
            if (this.sources[key].texture) {
                try {
                    this.gl.deleteTexture(this.sources[key].texture);
                } catch (error) {
                    // Do Nothing
                }
                delete this.sources[key].texture;
            }
        })
    }

    /**
     * Delete the color and height texture entirely
     */
    deleteData = () => {
        this.unloadTextures();
        // TODO: check what is needed
        for (let key in this.sources) {
            this.sources[key].rawData = undefined;
            if (this.sources[key].texElem) {
                this.sources[key].texElem.src = '';
            }
            this.sources[key].texElem = undefined;
        }
    }

    /**
     * Rotate this model matrix around the X axis
     * @param {Number} angle 
     */
    rotateX = (angle) => {
        this.modelMatrix = m4.rotateX(this.modelMatrix, angle);
    }

    /**
     * Rotate this model matrix around the Y axis
     * @param {Number} angle 
     */
    rotateY = (angle) => {
        this.modelMatrix = m4.rotateY(this.modelMatrix, angle);
    }

    /**
     * Rotate this model matrix around the Z axis
     * @param {Number} angle 
     */
    rotateZ = (angle) => {
        this.modelMatrix = m4.rotateZ(this.modelMatrix, angle);
    }

    /**
     * Scale this model matrix along the x and y axis
     * @param {Number} factor 
     */
    scale = (factor) => {
        this.modelMatrix = m4.scale(this.modelMatrix, v3.create(factor, factor, 1));
    }

    /**
     * Scale this model matrix aong the x and y axis
     * @param {Number} factor 
     */
    translate = (direction) => {
        this.modelMatrix = m4.translate(this.modelMatrix, direction);
    }

    drawCustom = (method, camera, patches) => {
        if (this.tileBufferInfo.kPatchBase !== this.terrender.getParameters().kPatchBase) {
            this.tileBufferInfo.recreateBuffers(this.gl);
        }
        patches.forEach((val, index) => {
            this.drawCustomPatch(method, camera, val);
        })
    }

    drawCustomPatch = (method, camera, patch) => {
        // TODO, how to handle this?
        this.terrender.getCounters().getBinNodeCounter().addToCounter(patch.lod);
        const viewProjectionMatrix = camera.viewProjectionMatrix;
        const mvpMatrix = m4.multiply(viewProjectionMatrix, this.modelMatrix);
        const defaultUniforms = {

            // Set texture to empty object if none available, else TWGL crashes when using webGL2
            heightTexture: this.sources['height']?.texture ?? Object.values(this.sources)[0]?.texture ?? {},
            colorTexture: (this.terrender.getParameters().noColorTextures ? this.gradientTexture.texture : this.sources['color']?.texture) || {},
            noColorTexture: this.terrender.getParameters().noColorTextures,
            mvpMatrix: mvpMatrix,
            coordRotationMatrix: patch.coordTransformationMatrix,
            sideLengthOS: this.sideLengthOS,
            noHeightTexture: this.noHeightTexture || this.isLoadingHeight,
            isLoadingColor: this.isLoadingColor,
            isLoadingHeight: this.isLoadingHeight,
            tileColor: this.color,
            heightScaling: this.terrender.getParameters().heightScaling * this.terrender.getParameters().verticalExaggeration,
            estMaxHeight: this.terrender.getParameters().estMaxHeight,
            modelMatrix: this.modelMatrix
        }


        method(this, patch, defaultUniforms)
    }
}

export default Tile;