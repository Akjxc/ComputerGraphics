"use strict";

const latitudeBands = 64;
const longitudeBands = 128;
const rotationSpeed = 12;
const bumpStrength = 0.015;

function buildSphere(latBands, lonBands) {
    const rowLength = lonBands + 1;
    const vertexCount = (latBands + 1) * rowLength;
    const positions = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices = new Uint16Array(6 * lonBands * (latBands - 1));

    for (let row = 0; row <= latBands; row++) {
        const t = 1 - row / latBands;
        const latitude = Math.PI * (t - 0.5);
        const radius = Math.cos(latitude);
        const y = Math.sin(latitude);

        for (let column = 0; column <= lonBands; column++) {
            const s = column / lonBands;
            const longitude = 2 * Math.PI * (s - 0.5);
            const vertex = row * rowLength + column;
            positions[3 * vertex] = radius * Math.sin(longitude);
            positions[3 * vertex + 1] = y;
            positions[3 * vertex + 2] = radius * Math.cos(longitude);
            uvs[2 * vertex] = s;
            uvs[2 * vertex + 1] = t;
        }
    }

    let index = 0;
    for (let row = 0; row < latBands; row++) {
        for (let column = 0; column < lonBands; column++) {
            const topLeft = row * rowLength + column;
            const topRight = topLeft + 1;
            const bottomLeft = topLeft + rowLength;
            const bottomRight = bottomLeft + 1;

            // 극에서는 한 변이 한 점으로 모여 셀마다 삼각형 하나만 남는다.
            if (row < latBands - 1) {
                indices[index++] = topLeft;
                indices[index++] = bottomLeft;
                indices[index++] = bottomRight;
            }
            if (row > 0) {
                indices[index++] = topLeft;
                indices[index++] = bottomRight;
                indices[index++] = topRight;
            }
        }
    }
    return { positions, uvs, indices };
}

function bindAttribute(gl, program, name, size, data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, name);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(location);
}

async function loadTexture(gl, url, unit, isHeight) {
    const image = new Image();
    image.src = url;
    await image.decode();

    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isHeight ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (!isHeight) {
        gl.generateMipmap(gl.TEXTURE_2D);
    }
    return { width: image.naturalWidth, height: image.naturalHeight };
}

function advanceRotation(angle, deltaSeconds) {
    return (angle + rotationSpeed * deltaSeconds) % 360;
}

async function initializeEarth() {
    const canvas = document.getElementById("gl-canvas");
    const gl = WebGLUtils.setupWebGL(canvas);
    if (!gl) {
        return;
    }
    const program = initShaders(gl, "vertex-shader", "fragment-shader");
    if (program === -1) {
        return;
    }
    gl.useProgram(program);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(8 / 255, 13 / 255, 24 / 255, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    const mesh = buildSphere(latitudeBands, longitudeBands);
    bindAttribute(gl, program, "aPosition", 3, mesh.positions);
    bindAttribute(gl, program, "aUV", 2, mesh.uvs);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    const uniform = (name) => gl.getUniformLocation(program, name);
    const modelViewLocation = uniform("uModelView");
    const normalMatrixLocation = uniform("uNormalMatrix");
    const view = lookAt(vec3(0, 0, 3), vec3(0, 0, 0), vec3(0, 1, 0));
    const projection = perspective(45, canvas.width / canvas.height, 0.1, 10);
    gl.uniformMatrix4fv(uniform("uProjection"), false, flatten(projection));

    // 조명 방향은 세계 좌표에 고정되므로 뷰 행렬만 적용한다.
    const lightEye = normalize(mult(view, vec4(-1, 0.35, 0.6, 0)).slice(0, 3));
    gl.uniform3fv(uniform("uLightDirEye"), lightEye);
    gl.uniform1i(uniform("uColorMap"), 0);
    gl.uniform1i(uniform("uHeightMap"), 1);
    gl.uniform1f(uniform("uBumpStrength"), bumpStrength);

    // 표면 지도: Reto Stöckli, NASA Earth Observatory, Blue Marble Next Generation (2004-07).
    // 고도·수심: NOAA NCEI ETOPO 2022, 60 arc-second Ice Surface.
    const [, heightMap] = await Promise.all([
        loadTexture(gl, "assets/earth-color.jpg", 0, false),
        loadTexture(gl, "assets/earth-height.png", 1, true)
    ]);
    gl.uniform2f(uniform("uHeightTexel"), 1 / heightMap.width, 1 / heightMap.height);

    let previousTimestamp;
    let angle = 0;

    function render(timestamp) {
        if (previousTimestamp !== undefined) {
            angle = advanceRotation(angle, (timestamp - previousTimestamp) / 1000);
        }
        previousTimestamp = timestamp;

        const modelView = mult(view, rotateY(angle));
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(modelViewLocation, false, flatten(modelView));
        gl.uniformMatrix3fv(normalMatrixLocation, false, flatten(normalMatrix(modelView, true)));
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
        requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
}

window.addEventListener("DOMContentLoaded", initializeEarth);
