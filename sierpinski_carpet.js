var canvas;
var gl;

var points = [];

var numTimesToSubdivide = 0;

var bufferId;

var colorIndex = 0;

var colors = [
    vec4( 1.0, 0.0, 0.0, 1.0 ), // red
    vec4( 0.0, 1.0, 0.0, 1.0 ), // green
    vec4( 0.0, 0.0, 1.0, 1.0 )  // blue
]

var color = colors[colorIndex];

function init() {
    canvas = document.getElementById("gl-canvas");

    gl = WebGLUtils.setupWebGL(canvas);
    if(!gl) {alert("WebGL isn't available");}

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(1.0, 1.0, 1.0, 1.0);

    var program = initShaders(gl, "vertex-shader", "fragment-shader");
    gl.useProgram(program);

    bufferId = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.bufferData(gl.ARRAY_BUFFER, 48*Math.pow(8, 6), gl.STATIC_DRAW);

    var vPosition = gl.getAttribLocation(program, "vPosition");
    gl.vertexAttribPointer(vPosition, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vPosition);

    var colorLoc = gl.getUniformLocation(program, "color");
    gl.uniform4fv(colorLoc, color);

    document.getElementById("slider").onchange = function(event) {
        numTimesToSubdivide = event.target.value;
        render();
    }
    var colorMenu = document.getElementById("color-menu")
    colorMenu.onclick = function() {
        colorIndex = colorMenu.selectedIndex;
        color = colors[colorIndex];
        gl.uniform4fv(colorLoc, color);
        render();
    }
    render();
}    

function square(a, b, c, d){
    points.push(
        a, b, c,
        a, c, d);
}

function divideSquare(a, b, c, d, count){
    if(count == 0){
        square(a, b, c, d);
    }
    else {
        var x = [a[0], mix(a, b, 1/3)[0], mix(a, b, 2/3)[0], b[0]];
        var y = [a[1], mix(a, d, 1/3)[1], mix(a, d, 2/3)[1], d[1]];

        for(var i=0; i<3; i++){
            for(var j=0; j<3; j++){
                if(i == 1 && j == 1){
                    continue; 
                }

                var dot1 = vec2(x[j], y[i]);
                var dot2 = vec2(x[j+1], y[i]);
                var dot3 = vec2(x[j+1], y[i+1]);
                var dot4 = vec2(x[j], y[i+1]);
                
                divideSquare(dot1, dot2, dot3, dot4, count - 1);
            }
        }
    }
}

function render(){
    var vertices = [
        vec2(-1, -1), // A
        vec2(1, -1), // B
        vec2(1, 1), // C
        vec2(-1, 1) // D
    ];
    points=[];
    divideSquare(vertices[0], vertices[1], vertices[2], vertices[3], numTimesToSubdivide);

    gl.bufferSubData(gl.ARRAY_BUFFER, 0, flatten(points));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, points.length);
    points = [];
}

window.onload = init;