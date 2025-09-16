#version 300 es
precision highp float;
precision highp usampler2D; 

in vec3 objectColor;
in vec2 texCoord;
in vec2 coord;

// Limited Height colouring (uncomment 1/2)
// in float isWhite;

uniform sampler2D colorTexture;
uniform bool isLoadingHeight;
uniform bool isLoadingColor;
uniform usampler2D normalsTexture;
uniform bool showSlope;

layout(location = 0) out vec4 color;
layout(location = 1) out vec4 xCoord;
layout(location = 2) out vec4 yCoord;

@import ./includes/FloatToRgba;

void main() {
   vec4 baseColor = texture(colorTexture, texCoord);
   color = baseColor;
    if (isLoadingHeight && !isLoadingColor) {
        color.a = 0.5;
    } else if (isLoadingHeight && isLoadingColor) {
        color = vec4(0.2, 0.2, 0.2, 1.0);
    }

    // Limited Height colouring (uncomment 2/2)
    // if (isWhite == 1.0) {
    //     color = vec4(0.0);
    // }

    if (showSlope) {
        
 
    uvec4 texData = texture(normalsTexture, texCoord);

    float theta_fraction = float(texData.g) / 65535.0;
    float theta_degrees = theta_fraction * 180.0;
    float slope_degrees = 90.0 - theta_degrees;
    color = vec4(vec3(slope_degrees / 180.0), 1.0);

    vec4 slopeColor = vec4(0.0);
    if (slope_degrees > 50.0) {
        slopeColor = vec4(1.0, 0.2, 0.2, 1.0);
    } 
    else if(slope_degrees > 40.0) {
        slopeColor = vec4(1.0, 0.5, 0.0, 1.0);
    } else if(slope_degrees > 30.0) {
        slopeColor = vec4(1.0, 1.0, 0.0, 1.0);
    } else {
        slopeColor = vec4(0.0, 0.0, 0.0, 0.0);
    }

    vec3 finalColor;
    if (slopeColor.a > 0.0) {
        finalColor = mix(baseColor.rgb, slopeColor.rgb, 0.4);
    } else {
        finalColor = baseColor.rgb;
    }



    color = vec4(finalColor, 1.0);
   }

    xCoord = floatToRgba(coord.x);
    yCoord = floatToRgba(coord.y);
}