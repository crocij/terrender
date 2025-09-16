

const createTiffTextureConfig = ({ baseTextureOptions, numberOfChannels, type }, gl, isWebGL2) => {
    const formatMappingWebGL = {
        1: gl.LUMINANCE,
        2: gl.LUMINANCE_ALPHA,
        3: gl.RGB,
        4: gl.RGBA
    };

    const formatMappingWebGL2 = {
        1: {
            'Uint8Array': gl.RED,
            'Uint16Array': gl.RED_INTEGER,
            'Float32Array': gl.RED,
        },
        2: {
            'Uint8Array': gl.RG,
            'Uint16Array': gl.RG_INTEGER,
            'Float32Array': gl.RG,
        },
        3: {
            'Uint8Array': gl.RGB,
            'Uint16Array': gl.RGB_INTEGER,
            'Float32Array': gl.RGB,
        },
        4: {
            'Uint8Array': gl.RGBA,
            'Uint16Array': gl.RGBA_INTEGER,
            'Float32Array': gl.RGBA,
        }
    }

    const typeMapping = {
        'Uint16Array': gl.UNSIGNED_SHORT,
        'Uint8Array': gl.UNSIGNED_BYTE,
        'Float32Array': gl.FLOAT
    }

    const internalFormatMappingWebGL2 = {
        1: {
            'Uint8Array': gl.R8,
            'Uint16Array': gl.R16UI,
            'Float32Array': gl.R32F,
        },
        2: {
            'Uint8Array': gl.RG8,
            'Uint16Array': gl.RG16UI,
            'Float32Array': gl.RG32F,
        },
        3: {
            'Uint8Array': gl.RGB8,
            'Uint16Array': gl.RGB16UI,
            'Float32Array': gl.RGB32F,
        },
        4: {
            'Uint8Array': gl.RGBA8,
            'Uint16Array': gl.RGBA16UI,
            'Float32Array': gl.RGBA32F,
        }
    }

    const internalFormatMappingWebGL = {
        1: gl.LUMINANCE,
        2: gl.LUMINANCE_ALPHA,
        3: gl.RGB,
        4: gl.RGBA
    };

    baseTextureOptions.type = typeMapping[type];
    baseTextureOptions.format = isWebGL2 ? formatMappingWebGL2[numberOfChannels][type] : formatMappingWebGL[numberOfChannels];
    baseTextureOptions.internalFormat = isWebGL2 ? internalFormatMappingWebGL2[numberOfChannels][type] : internalFormatMappingWebGL[numberOfChannels];

    // defaults?
    baseTextureOptions.wrap = gl.CLAMP_TO_EDGE;
    baseTextureOptions.minMag = gl.NEAREST;

    return baseTextureOptions;
}

const createPngIOSConfig = (baseTextureOptions, gl, isWebGL2) => {

    let textureConfig = { ...baseTextureOptions };
    if (isWebGL2) {
        textureConfig.internalFormat = gl.R32F;
    }
    // defaults?
    textureConfig.wrap = gl.CLAMP_TO_EDGE;
    textureConfig.minMag = gl.NEAREST;
    return textureConfig;
}

export { createTiffTextureConfig, createPngIOSConfig };