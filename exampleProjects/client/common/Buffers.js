import * as twgl from 'twgl.js';

class Buffers {
    #gl;
    #combinedRenderTarget;
    #colorTexture;
    #pixelPosTextureX;
    #pixelPosTextureY;
    #prevHeight;
    #prevWidth;

    constructor(gl) {
        this.#gl = gl;
    }

    createBuffers = () => {
        if (this.#prevHeight === this.#gl.canvas.height && this.#prevWidth === this.#gl.canvas.width) {
            return;
        }

        this.#prevHeight = this.#gl.canvas.height;
        this.#prevWidth = this.#gl.canvas.width;

        this.#combinedRenderTarget = this.#gl.createFramebuffer();
        this.#gl.bindFramebuffer(this.#gl.FRAMEBUFFER, this.#combinedRenderTarget);

        // Create Color
        this.#colorTexture = twgl.createTexture(this.#gl, {
            height: this.#gl.canvas.height,
            width: this.#gl.canvas.width,
            format: this.#gl.RGBA,
            minMag: this.#gl.NEAREST,
        });
        this.#gl.framebufferTexture2D(this.#gl.FRAMEBUFFER, this.#gl.COLOR_ATTACHMENT0, this.#gl.TEXTURE_2D, this.#colorTexture, 0);


        // Create Pos X
        this.#pixelPosTextureX = twgl.createTexture(this.#gl, {
            height: this.#gl.canvas.height,
            width: this.#gl.canvas.width,
            format: this.#gl.RGBA,
            minMag: this.#gl.NEAREST,
        });
        this.#gl.framebufferTexture2D(this.#gl.FRAMEBUFFER, this.#gl.COLOR_ATTACHMENT1, this.#gl.TEXTURE_2D, this.#pixelPosTextureX, 0);


        // Create Pos Y
        this.#pixelPosTextureY = twgl.createTexture(this.#gl, {
            height: this.#gl.canvas.height,
            width: this.#gl.canvas.width,
            format: this.#gl.RGBA,
            minMag: this.#gl.NEAREST,
        });
        this.#gl.framebufferTexture2D(this.#gl.FRAMEBUFFER, this.#gl.COLOR_ATTACHMENT2, this.#gl.TEXTURE_2D, this.#pixelPosTextureY, 0);

        this.#gl.drawBuffers([
            this.#gl.COLOR_ATTACHMENT0,
            this.#gl.COLOR_ATTACHMENT1,
            this.#gl.COLOR_ATTACHMENT2,
        ])

        // Add Depth buffer
        const depthBuffer = this.#gl.createRenderbuffer();
        this.#gl.bindRenderbuffer(this.#gl.RENDERBUFFER, depthBuffer);
        this.#gl.renderbufferStorage(this.#gl.RENDERBUFFER, this.#gl.DEPTH_COMPONENT16, this.#prevWidth, this.#prevHeight);
        this.#gl.framebufferRenderbuffer(this.#gl.FRAMEBUFFER, this.#gl.DEPTH_ATTACHMENT, this.#gl.RENDERBUFFER, depthBuffer);
    }

    getColorTexture = () => {
        return this.#colorTexture;
    }

    getPixelPosTextureX = () => {
        return this.#pixelPosTextureX;
    }

    getPixelPosTextureY = () => {
        return this.#pixelPosTextureY;
    }

    getRenderTarget = () => {
        return this.#combinedRenderTarget;
    }
}

export default Buffers;