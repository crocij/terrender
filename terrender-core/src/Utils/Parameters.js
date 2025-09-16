const paramsRequiringRedraw = [
    'showLodAsColor',
    'renderFlat',
    'renderGeometry',
    'renderKPatchLines',
    'renderUniColor',
    'verticalExaggeration'
];

const paramsRequiringUpdateDataStructures = [
    'kPatchBase',
    'currentLod',
    'errorThreshold',
    'useCullingMetric',
    'useGeomMetric',
    'heightScaling',
    'useDistanceMetric',
    'useMinMaxForErrors',
    'estMaxHeight'
];

const paramsRequiringResetBintree = [
    'kPatchBase',
    'currentLod',
];

const paramsRequiringReloadGeomError = [
    'useGeomMetric',
    'getGeomErrorSlug',
    'kPatchBase',
    'currentLod',
]

class Parameters {
    #terrender;

    constructor(terrender, parameters = {}) {
        this.#terrender = terrender;
        this._shouldRedraw = false;
        this._shouldRecalculate = false;
        this._shouldResetBintree = false;
        this._shouldReloadGeomError = false;
        this.kPatchBase = parameters.kPatchBase || 129;
        this.tileSideLength = parameters.tileSideLength || 257;
        this.maxLod = parameters.maxLod || 7;
        this.currentLod = parameters.currentLod || 7;
        this.errorThreshold = parameters.errorThreshold || 0.01;
        this.useCullingMetric = parameters.useCullingMetric !== undefined ? parameters.useCullingMetric : true;
        this.useDistanceMetric = parameters.useDistanceMetric !== undefined ? parameters.useDistanceMetric : true;
        this.maxGpuCache = parameters.maxGpuCache || 200;
        this.maxRamCache = parameters.maxRamCache || 400;
        this.disableUpdateOnCam = parameters.disableUpdateOnCam || false;
        this.getGeomErrorSlug = parameters.getGeomErrorSlug;
        this.useGeomMetric = parameters.useGeomMetric !== undefined ? parameters.useGeomMetric : false;
        this.useMinMaxForErrors = parameters.useMinMaxForErrors || false;
        this.boundaries = parameters.boundaries || [-180, -90, 180, 90];
        this.verticalExaggeration = parameters.verticalExaggeration || 1;

        // Calculate height scaling based on the average latitude in the data set
        this.heightScaling = parameters.heightScaling;
        if (this.heightScaling === undefined) {
            let avgLat = (this.boundaries[1] + this.boundaries[3]) / 2;
            let avgLatRadians = (avgLat / 360) * 2 * Math.PI;

            // 110000 dist of ne degree long at equator (m)
            let distDegreeLong = Math.cos(avgLatRadians) * 111321;
            this.heightScaling = 1 / distDegreeLong;
        }
        this.xStart = parameters.xStart || 0;
        this.yStart = parameters.yStart || 0;
        this.noColorTextures = parameters.noColorTextures || false;
        this.colorIsTiff = parameters.colorIsTiff || false;
        this.heightIsTiff = parameters.heightIsTiff || false;
        this.sources = parameters.sources || {
            height: {
                name: 'height',
                isLoading: false,
                noTexture: false,
                textureSourceCallback: (lod, xIndex, yIndex) => `asset/height/${lod}/${xIndex}/${yIndex}`,
                isHeightTexture: true,
                isTiff: this.heightIsTiff,
                isPNG: !this.heightIsTiff
            },
            color: {
                name: 'color',
                isLoading: false,
                noTexture: false,
                textureSourceCallback: (lod, xIndex, yIndex) => `asset/color/${lod}/${xIndex}/${yIndex}`,
                isTiff: this.colorIsTiff,
            }
        };
        this.estMaxHeight = parameters.estMaxHeight || 10000;
        this.distanceMetricExponent = parameters.distanceMetricExponent || 2;
        this.dynamicBinTreeUpdate = parameters.dynamicBinTreeUpdate !== undefined ? parameters.dynamicBinTreeUpdate : true;
        this.dynamicBinTreeUpdateTreeLengthRatio = parameters.dynamicBinTreeUpdateTreeLengthRatio !== undefined ? parameters.dynamicBinTreeUpdateTreeLengthRatio : 0.75;
        this.dynamicBinTreeUpdateNotReadyRatio = parameters.dynamicBinTreeUpdateNotReadyRatio !== undefined ? parameters.dynamicBinTreeUpdateNotReadyRatio : 0.2;
        this.errorCallback = typeof parameters.errorCallback === 'function' ? parameters.errorCallback : (err, message) => {
            console.log(message);
            console.error(err);
        };
        this.isIOS = (
            (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) ||

            // https://stackoverflow.com/questions/57776001/how-to-detect-ipad-pro-as-ipad-using-javascript 
            (navigator.maxTouchPoints && navigator.maxTouchPoints > 2 && /Macintosh/.test(navigator.userAgent)
            ));
        this.calculateDerivedParams();
        this.processSourceParam();
    }

    /**
     * Set a specific param, this method as well requests an execution of the render loop body if required
     * @param {string} name 
     * @param {*} value 
     * @returns 
     */
    setParam = (name, value) => {
        if (this[name] === undefined) {
            console.warn('Unknown Param: ' + name)
            return;
        }
        if (this[name] === value) {
            return
        }
        this[name] = value;
        let requestRender = false;
        if (paramsRequiringRedraw.find(param => param === name)) {
            this._shouldRedraw = true;
            requestRender = true;
        }
        if (paramsRequiringUpdateDataStructures.find(param => param === name)) {
            requestRender = true;
            this._shouldRecalculate = true;
            this.calculateDerivedParams();
        }
        if (paramsRequiringResetBintree.find(param => param === name)) {
            requestRender = true;
            this._shouldResetBintree = true;
            this.calculateDerivedParams();
        }
        if (paramsRequiringReloadGeomError.find(param => param === name)) {
            if (this.useGeomMetric || typeof this.getGeomErrorSlug == 'function') {
                requestRender = true;
                this._shouldReloadGeomError = true;
            }
        }

        if (name === 'sources') {
            console.warn("Dynamic setting of sources not yet supported!")
            this.processSourceParam();
        }

        requestRender && this.#terrender.requestRender();
    }

    /**
     * Set multiple params at once with an object like this: {paramName: newValue, param2Name: newValue2}
     * @param {object} params 
     */
    setParams = (params) => {
        Object.keys(params).forEach(paramName => {
            this.setParam(paramName, params[paramName]);
        })
    }

    /**
     * Calculate Params that are dynamic based on other params
     */
    calculateDerivedParams = () => {
        this.lodsFirstMblock = 2 * Math.log2((this.tileSideLength - 1) / (this.kPatchBase - 1));

        // Note that maxLod also has a zero lod e.g. maxLod 7 -> 8 different lod levels
        this.maxBinLod = this.lodsFirstMblock + this.currentLod * 2;
    }

    /**
     * Determine and set isHeight Texture
     */
    processSourceParam = () => {
        const tmpSources = this.sources
        let foundHeight = false;
        if (Object.keys(tmpSources).length !== 0) {
            this.sources = Object.keys(tmpSources).reduce((acc, key) => {
                acc[key] = {
                    ...tmpSources[key],
                };
                if (key === 'height') {
                    acc[key].isHeightTexture = true;
                    foundHeight = true;
                    if (acc[key].isPNG) {
                        acc[key].dataType = 'Float32Array';
                        acc[key].nrOfChannels = 1;
                    }
                }
                if (acc[key].isPNG) {
                    acc[key].dataType = acc[key].dataType || 'Uint8Array';
                    acc[key].nrOfChannels = acc[key].nrOfChannels || 4;
                }
                return acc;
            }, {});

            // If no texture has been named height set first texture config as height
            if (!foundHeight) {
                this.sources[Object.keys(this.tmpSources)[0]].isHeightTexture = true;
            }
        }
    }

    /**
     * ATTENTION: This method resets the redraw flag
     * @returns {Boolean} Returns true if a change in the parameters requires a redraw to take action
     */
    shouldRedraw = () => {
        let res = this._shouldRedraw;
        this._shouldRedraw = false;
        return res;
    }

    /**
     * ATTENTION: This method resets the recalculate flag
     * @returns {Boolean} Returns true if a change in the parameters requires a recalculation of the triangulation to take action
     */
    shouldRecalculate = () => {
        let res = this._shouldRecalculate;
        this._shouldRecalculate = false;
        return res;
    }

    /**
     * ATTENTION: This method resets the reset bintree flag
     * @returns {Boolean} Returns true if a change in the parameters requires a entire reset of the bintree to take action
     */
    shouldResetBintree = () => {
        let res = this._shouldResetBintree;
        this._shouldResetBintree = false;
        return res;
    }

    /**
     * ATTENTION: This method resets the reload geometric error flag
     * @returns {Boolean} Returns true if a change in the parameters requires a reload of the geometric error to take action
     */
    shouldReloadGeomError = () => {
        let res = this._shouldReloadGeomError;
        this._shouldReloadGeomError = false;
        return res;
    }
}

export default Parameters;