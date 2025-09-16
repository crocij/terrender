import Camera from '../Utils/Camera.js';
import QuadtreeNode from './QuadtreeNode.js';

class NodeList {
    /**
     * 
     * @param {Array.<QuadtreeNode>} nodes
     */
    constructor(nodes = []) {
        this.size = 0;
        this.first = undefined;
        this.last = undefined;

        nodes.reverse().forEach((node) => {
            node.addFirstToList(this);
        });
    }

    increaseSize = () => {
        this.size += 1;
    }

    decreaseSize = () => {
        this.size -= 1;
    }

    setFirst = (node) => {
        this.first = node;
    }

    setLast = (node) => {
        this.last = node;
    }
}

class Quadtree {

    /**
     * 
     * @param {Terrender} terrender 
     * @param {Array.<Number>} boundaries in world space
     * @param {Number} x left most x Coordinate for getting data
     * @param {Number} y bottom most y Coordinate for getting data
     */
    constructor(terrender, boundaries, x, y) {
        this.gl = terrender.getGl();
        this.terrender = terrender;
        this.roots = [];
        this.boundaries = boundaries;
        let xLength = Math.abs(boundaries[0] - boundaries[2]);
        let yLength = Math.abs(boundaries[1] - boundaries[3]);

        if (xLength >= yLength) {
            let nrOfMblocks = Math.round(xLength / yLength);
            for (let i = 0; i < nrOfMblocks; i++) {
                let center = [
                    boundaries[0] + (i + 0.5) * yLength,
                    boundaries[1] + 0.5 * yLength
                ]
                this.roots.push(new QuadtreeNode(terrender, center[0], center[1], x + i, y, yLength, 0, this));
            }
        } else {
            let nrOfMblocks = Math.round(yLength / xLength);
            for (let i = 0; i < nrOfMblocks; i++) {
                let center = [
                    boundaries[0] + 0.5 * xLength,
                    boundaries[1] + (0.5 + i) * xLength
                ]
                this.roots.push(new QuadtreeNode(terrender, center[0], center[1], x, y + i, xLength, 0, this));
            }
        }

        this.renderList = new NodeList();
        this.onGPUList = new NodeList();
        this.onRAMList = new NodeList();
        this.futureList = new NodeList();

        this.drawableNodes = [];
    }

    /**
     * Swap the future and render list
     */
    swapLists = () => {
        if (this.futureList.size == 0) {
            return;
        }

        while (this.renderList.first !== undefined) {
            let node = this.renderList.first;
            node.resetPatchesToDraw();
            node.removeFromCurrentList();
            if (node.futureList === undefined) {
                node.addFirstToList(this.onGPUList);
            }
        }

        while (this.futureList.first !== undefined) {
            let node = this.futureList.first;
            node.removeFromFutureList();
            let patches = node.resetFuturePatchesToDraw();
            node.setPatchesToDraw(patches);
            node.addFirstToList(this.renderList);
        }
    }

    drawCustom = (method, camera) => {
        let node = this.renderList.first;
        
        while (node != undefined) {
            node.drawCustom(method, camera);
            node = node.next;
        }
    }

    /**
     * Start loading the data for the nodes in the future list
     */
    loadData = () => {
        let node = this.futureList.first;
        while (node !== undefined) {
            node.loadData();
            node = node.futureNext;
        }
    }

    /**
     * Clean up caches (RAM and GPU)
     */
    cleanUpUnusedData = () => {
        this.unloadUnusedData();
        this.deleteUnusedData();
    }

    /**
     * Clean up GPU cache
     */
    unloadUnusedData = () => {
        while (this.onGPUList.size > this.terrender.getParameters().maxGpuCache) {
            let lastNode = this.onGPUList.last;
            lastNode.unloadData();
        }
    }

    /**
     * Clean up RAM cache
     */
    deleteUnusedData = () => {
        while (this.onRAMList.size > this.terrender.getParameters().maxRamCache) {
            let lastNode = this.onRAMList.last;
            lastNode.deleteData();
        }
    }

    /**
     * Creates a formatted string with the tile count information
     * @returns {String}
     */
    tileCountToString = () => {
        return "Tiles rendered: " + this.renderList.size + "; Tiles idling on GPU: " + this.onGPUList.size + "; Total tiles on GPU: " + (this.renderList.size + this.onGPUList.size) + "; Tiles in RAM: " + this.onRAMList.size;
    }

    /**
     * Returns the height value as in the height texture for the specified coordinate using bilinear interpolation
     * @param {Number} xCoord 
     * @param {Number} yCoord 
     * @returns {Number}
     */
    getHeightValue = (xCoord, yCoord) => {
        if (
            xCoord < this.boundaries[0] || xCoord > this.boundaries[2] ||
            yCoord < this.boundaries[1] || yCoord > this.boundaries[3]
        ) {
            return this.terrender.getParameters().estMaxHeight;
        }

        // Determine root node e.g. effective tree to search in
        let node = this.roots.find((node) => {
            let center = node.getCenter();
            let sideOffset = node.sideLength / 2;
            return (
                xCoord > center[0] - sideOffset && xCoord < center[0] + sideOffset &&
                yCoord > center[1] - sideOffset && yCoord < center[1] + sideOffset
            )
        });

        let possibleNodes = [];

        while (node) {
            let center = [node.centerWidth, node.centerHeight];
            possibleNodes.unshift(node);
            if (xCoord <= center[0] && yCoord <= center[1]) {
                node = node.lowerLeftChild;
            } else if (xCoord > center[0] && yCoord <= center[1]) {
                node = node.lowerRightChild
            } else if (xCoord > center[0] && yCoord > center[1]) {
                node = node.upperRightChild
            } else if (xCoord <= center[0] && yCoord > center[1]) {
                node = node.upperLeftChild
            }
        }

        node = possibleNodes.find(elem => elem.tile && elem.tile.isHeightReady())
        if (!node || !node.tile.getHeightData()) {
            return this.terrender.getParameters().estMaxHeight;
        }

        let tile = node.tile;
        let sideLengthPixel = Math.sqrt(tile.getHeightData().length)
        let lowerLeftCorner = [node.getCenter()[0] - node.sideLength / 2, node.getCenter()[1] - node.sideLength / 2];
        let xCoordTransformed = xCoord - lowerLeftCorner[0];
        let yCoordTransformed = yCoord - lowerLeftCorner[1];
        // Get the indices of the value to the lower left upper right (abo)
        let lowerXIndex = Math.floor((xCoordTransformed / node.sideLength) * (sideLengthPixel - 1));
        let lowerYIndex = sideLengthPixel - 1 - Math.floor((yCoordTransformed / node.sideLength) * (sideLengthPixel - 1));
        let upperXIndex = lowerXIndex;
        let upperYIndex = lowerYIndex;
        let fx = 0.0;
        let fy = 0.0;
        let cellSize = node.sideLength / (sideLengthPixel - 1);
        if (lowerXIndex !== sideLengthPixel - 1) {
            upperXIndex = lowerXIndex + 1;
            fx = (xCoordTransformed - lowerXIndex * cellSize) / cellSize;
        }
        if (lowerYIndex !==  0) {
            upperYIndex = lowerYIndex - 1;
            fy = (yCoordTransformed - (sideLengthPixel - 1 - lowerYIndex) * cellSize) / cellSize;
        }

        let result = (
            fx * fy * tile.getHeightData()[lowerXIndex + lowerYIndex * sideLengthPixel] +
            (1-fx) * fy * tile.getHeightData()[upperXIndex + lowerYIndex * sideLengthPixel] +
            (1-fx) * (1-fy) * tile.getHeightData()[upperXIndex + upperYIndex * sideLengthPixel] +
            fx * (1-fy) * tile.getHeightData()[lowerXIndex + upperYIndex * sideLengthPixel]
        )

        return result || this.terrender.getParameters().estMaxHeight;
    }
}

export default Quadtree;