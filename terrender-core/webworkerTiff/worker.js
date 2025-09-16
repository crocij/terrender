
import * as GeoTIFF from 'geotiff';

onmessage = async (e) => {
    const tiff = await GeoTIFF.fromArrayBuffer(e.data);
    const image = await tiff.getImage();
    const rasters = await image.readRasters({ interleave: true });

    const type = rasters.constructor.name;
    const width = rasters.width;
    const height = rasters.height;
    const numberOfChannels = image.getSamplesPerPixel();
    const pixelType = rasters.pixelType;

    const meta = {
        type,
        width,
        height,
        numberOfChannels,
        pixelType
    }

    postMessage({ buffer: rasters.buffer, meta }, [rasters.buffer]);

}