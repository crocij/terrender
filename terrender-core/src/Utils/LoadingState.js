class LoadingState {

    /**
     * @param {Timer} timer 
     */
    constructor(timer, callback = () => { }) {
        this.changed = true;
        this.initTime = undefined;
        this.textureUpdateTimer = timer.addTimer("textureUpdate", "Texture Loading Step")
        this.callback = callback;
        this.currentlyLoading = {};
        this._isLoading = false;
    }

    setChanged = () => {
        this.changed = true;
        this.callback();
    }

    /**
     * Start the timer if no time is already running
     */
    startTimer = () => {
        this._isLoading = true;
        if (Object.keys(this.currentlyLoading).length === 0) {
            this.initTime = Date.now();
        }
    }

    /**
     * End the timer if one is running and no more data is being loaded
     */
    endTimer = () => {
        this._isLoading = Object.keys(this.currentlyLoading).length !== 0
        if (!this._isLoading && this.initTime) {
            this.textureUpdateTimer.addManualMeasurement(Date.now() - this.initTime);
            this.initTime = undefined;
        }
    }

    registerStart = (textureName) => {
        this.startTimer();
        if (!this.currentlyLoading[textureName]) {
            this.currentlyLoading[textureName] = 0;
        }
        this.currentlyLoading[textureName] += 1;
    }

    registerFinish(textureName) {
        this.currentlyLoading[textureName] -= 1;
        if (this.currentlyLoading[textureName] === 0) {
            delete this.currentlyLoading[textureName];
        }
        this.setChanged();
        this.endTimer();
    }

    /**
     * Check if a texture finished loading since this method has been called the last time
     * @returns {Boolean}
     */
    hasChanged = () => {
        if (this.changed) {
            this.changed = false;
            return true;
        }
        return false;
    }

    /**
     * Returns true if currently some texture is being loaded
     * @returns {Boolean}
     */
    isLoading = () => {
        // check if any texture is loading
        return this._isLoading;
    }

}

export default LoadingState;