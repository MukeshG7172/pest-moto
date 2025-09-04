'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Square, Download, Upload, Settings, Wifi, WifiOff, Circle, RotateCcw } from 'lucide-react';

const IrrigationSystem = () => {
  const canvasRef = useRef(null);
  const [fieldDimensions, setFieldDimensions] = useState({ width: 50, height: 50 });
  const [fieldShape, setFieldShape] = useState('rectangle');
  const [pathType, setPathType] = useState('zigzag');
  const [robotPosition, setRobotPosition] = useState({ x: 0, y: 0 });
  const [isSimulating, setIsSimulating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentPathIndex, setCurrentPathIndex] = useState(0);
  const [generatedPath, setGeneratedPath] = useState([]);
  const [coveredArea, setCoveredArea] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const [robotStatus, setRobotStatus] = useState('Idle');
  const [waterLevel, setWaterLevel] = useState(85);
  const [batteryLevel, setBatteryLevel] = useState(92);
  const [sprinklerRadius, setSprinklerRadius] = useState(3);
  const [robotSpeed, setRobotSpeed] = useState(50);
  const [customPoints, setCustomPoints] = useState([]);
  const [isDrawingCustom, setIsDrawingCustom] = useState(false);
  const [drawingMode, setDrawingMode] = useState('point'); // 'point', 'line', 'curve'
  const [selectedPointIndex, setSelectedPointIndex] = useState(-1);
  const [tempLine, setTempLine] = useState(null);
  const [pathHistory, setPathHistory] = useState([]);

  // WebSocket connection simulation
  useEffect(() => {
    const interval = setInterval(() => {
      if (isConnected && isSimulating) {
        // Simulate robot telemetry updates
        setBatteryLevel(prev => Math.max(20, prev - 0.1));
        setWaterLevel(prev => Math.max(0, prev - 0.2));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isConnected, isSimulating]);

  // Path generation algorithms
  const generateZigzagPath = (width, height) => {
    const path = [];
    const stepSize = sprinklerRadius * 1.8; // Overlap for coverage
    const rows = Math.ceil(height / stepSize);
    
    for (let i = 0; i < rows; i++) {
      const y = i * stepSize;
      if (i % 2 === 0) {
        // Left to right
        for (let x = 0; x <= width; x += stepSize) {
          path.push({ x: Math.min(x, width), y: Math.min(y, height) });
        }
      } else {
        // Right to left
        for (let x = width; x >= 0; x -= stepSize) {
          path.push({ x: Math.max(x, 0), y: Math.min(y, height) });
        }
      }
    }
    return path;
  };

  const generateSpiralPath = (width, height) => {
    const path = [];
    const stepSize = sprinklerRadius * 1.8;
    let minX = 0, maxX = width, minY = 0, maxY = height;
    let x = 0, y = 0;
    let direction = 0; // 0: right, 1: down, 2: left, 3: up

    while (minX <= maxX && minY <= maxY) {
      switch (direction) {
        case 0: // Moving right
          for (x = minX; x <= maxX; x += stepSize) {
            path.push({ x: Math.min(x, width), y });
          }
          x -= stepSize;
          minY += stepSize;
          y = minY;
          break;
        case 1: // Moving down
          for (y = minY; y <= maxY; y += stepSize) {
            path.push({ x, y: Math.min(y, height) });
          }
          y -= stepSize;
          maxX -= stepSize;
          x = maxX;
          break;
        case 2: // Moving left
          for (x = maxX; x >= minX; x -= stepSize) {
            path.push({ x: Math.max(x, 0), y });
          }
          x += stepSize;
          maxY -= stepSize;
          y = maxY;
          break;
        case 3: // Moving up
          for (y = maxY; y >= minY; y -= stepSize) {
            path.push({ x, y: Math.max(y, 0) });
          }
          y += stepSize;
          minX += stepSize;
          x = minX;
          break;
        default:
          break;
      }
      direction = (direction + 1) % 4;
    }
    return path;
  };

  const generateCustomPath = () => {
    if (customPoints.length < 2) return [];
    
    let path = [];
    
    if (drawingMode === 'point') {
      path = [...customPoints];
    } else if (drawingMode === 'line') {
      // Connect points with straight lines, adding intermediate points for smooth robot movement
      for (let i = 0; i < customPoints.length - 1; i++) {
        const start = customPoints[i];
        const end = customPoints[i + 1];
        const distance = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2);
        const steps = Math.ceil(distance / (sprinklerRadius * 0.5)); // Dense points for coverage
        
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          path.push({
            x: start.x + (end.x - start.x) * t,
            y: start.y + (end.y - start.y) * t
          });
        }
      }
    } else if (drawingMode === 'curve') {
      // Create smooth curves using Catmull-Rom spline
      if (customPoints.length >= 4) {
        path = generateSmoothCurve(customPoints);
      } else {
        path = [...customPoints];
      }
    }
    
    return path;
  };

  const generateSmoothCurve = (points) => {
    if (points.length < 4) return points;
    
    const curvePoints = [];
    
    // Catmull-Rom spline interpolation
    for (let i = 1; i < points.length - 2; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2];
      
      const numSegments = Math.ceil(
        Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2) / (sprinklerRadius * 0.5)
      );
      
      for (let t = 0; t <= 1; t += 1 / numSegments) {
        const t2 = t * t;
        const t3 = t2 * t;
        
        const x = 0.5 * (
          (2 * p1.x) +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
        );
        
        const y = 0.5 * (
          (2 * p1.y) +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
        );
        
        curvePoints.push({ x, y });
      }
    }
    
    return curvePoints.length > 0 ? curvePoints : points;
  };

  const generatePath = () => {
    let path = [];
    const { width, height } = fieldDimensions;

    switch (pathType) {
      case 'zigzag':
        path = generateZigzagPath(width, height);
        break;
      case 'spiral':
        path = generateSpiralPath(width, height);
        break;
      case 'custom':
        path = generateCustomPath();
        break;
      default:
        path = generateZigzagPath(width, height);
    }

    setGeneratedPath(path);
    setCurrentPathIndex(0);
    setCoveredArea([]);
    if (path.length > 0) {
      setRobotPosition(path[0]);
    }
  };

  // Canvas drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const scale = Math.min(canvas.width / fieldDimensions.width, canvas.height / fieldDimensions.height) * 0.8;
    const offsetX = (canvas.width - fieldDimensions.width * scale) / 2;
    const offsetY = (canvas.height - fieldDimensions.height * scale) / 2;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw field boundary
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    if (fieldShape === 'rectangle') {
      ctx.strokeRect(offsetX, offsetY, fieldDimensions.width * scale, fieldDimensions.height * scale);
    } else if (fieldShape === 'circle') {
      const radius = Math.min(fieldDimensions.width, fieldDimensions.height) / 2;
      ctx.beginPath();
      ctx.arc(offsetX + fieldDimensions.width * scale / 2, offsetY + fieldDimensions.height * scale / 2, radius * scale, 0, 2 * Math.PI);
      ctx.stroke();
    }

    // Draw covered area
    ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
    coveredArea.forEach(point => {
      ctx.beginPath();
      ctx.arc(offsetX + point.x * scale, offsetY + point.y * scale, sprinklerRadius * scale, 0, 2 * Math.PI);
      ctx.fill();
    });

    // Draw planned path
    if (generatedPath.length > 0) {
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(offsetX + generatedPath[0].x * scale, offsetY + generatedPath.y * scale);
      for (let i = 1; i < generatedPath.length; i++) {
        ctx.lineTo(offsetX + generatedPath[i].x * scale, offsetY + generatedPath[i].y * scale);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw path points
      ctx.fillStyle = '#9ca3af';
      generatedPath.forEach((point, index) => {
        ctx.beginPath();
        ctx.arc(offsetX + point.x * scale, offsetY + point.y * scale, 2, 0, 2 * Math.PI);
        ctx.fill();
      });
    }

    // Draw custom path points and editing tools
    if (pathType === 'custom' && isDrawingCustom) {
      // Draw custom points with different styles based on mode
      customPoints.forEach((point, index) => {
        const x = offsetX + point.x * scale;
        const y = offsetY + point.y * scale;
        
        // Highlight selected point
        if (index === selectedPointIndex) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, 2 * Math.PI);
          ctx.fill();
          
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, 2 * Math.PI);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#3b82f6';
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, 2 * Math.PI);
          ctx.fill();
        }
        
        // Draw point index
        ctx.fillStyle = '#fff';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(index + 1, x, y + 3);
      });
      
      // Draw connections based on drawing mode
      if (customPoints.length > 1) {
        ctx.strokeStyle = drawingMode === 'curve' ? '#8b5cf6' : '#3b82f6';
        ctx.lineWidth = 2;
        
        if (drawingMode === 'line' || drawingMode === 'point') {
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(offsetX + customPoints[0].x * scale, offsetY + customPoints.y * scale);
          for (let i = 1; i < customPoints.length; i++) {
            ctx.lineTo(offsetX + customPoints[i].x * scale, offsetY + customPoints[i].y * scale);
          }
          ctx.stroke();
        } else if (drawingMode === 'curve' && customPoints.length >= 4) {
          const curvePoints = generateSmoothCurve(customPoints);
          if (curvePoints.length > 0) {
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(offsetX + curvePoints[0].x * scale, offsetY + curvePoints.y * scale);
            for (let i = 1; i < curvePoints.length; i++) {
              ctx.lineTo(offsetX + curvePoints[i].x * scale, offsetY + curvePoints[i].y * scale);
            }
            ctx.stroke();
          }
        }
      }
      
      // Draw temporary line while dragging
      if (tempLine) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(tempLine.startX, tempLine.startY);
        ctx.lineTo(tempLine.endX, tempLine.endY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Draw robot
    const robotX = offsetX + robotPosition.x * scale;
    const robotY = offsetY + robotPosition.y * scale;
    
    // Robot body
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(robotX, robotY, 8, 0, 2 * Math.PI);
    ctx.fill();
    
    // Robot direction indicator
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(robotX, robotY);
    ctx.lineTo(robotX + 12, robotY);
    ctx.stroke();

    // Current spray area
    if (isSimulating && !isPaused) {
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(robotX, robotY, sprinklerRadius * scale, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

  }, [robotPosition, generatedPath, coveredArea, fieldDimensions, fieldShape, sprinklerRadius, isSimulating, isPaused, customPoints, isDrawingCustom, drawingMode, selectedPointIndex, tempLine, pathType]);

  // Simulation control
  useEffect(() => {
    if (!isSimulating || isPaused || generatedPath.length === 0) return;

    const interval = setInterval(() => {
      setCurrentPathIndex(prevIndex => {
        if (prevIndex >= generatedPath.length - 1) {
          setIsSimulating(false);
          setRobotStatus('Mission Complete');
          return prevIndex;
        }

        const nextIndex = prevIndex + 1;
        const nextPosition = generatedPath[nextIndex];
        setRobotPosition(nextPosition);
        
        // Add to covered area
        setCoveredArea(prev => [...prev, nextPosition]);
        setRobotStatus('Irrigating');
        
        return nextIndex;
      });
    }, 1000 / (robotSpeed / 10)); // Speed control

    return () => clearInterval(interval);
  }, [isSimulating, isPaused, generatedPath, robotSpeed]);

  // Canvas click handler for custom path
  const handleCanvasClick = (event) => {
    if (!isDrawingCustom) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(canvas.width / fieldDimensions.width, canvas.height / fieldDimensions.height) * 0.8;
    const offsetX = (canvas.width - fieldDimensions.width * scale) / 2;
    const offsetY = (canvas.height - fieldDimensions.height * scale) / 2;

    const x = (event.clientX - rect.left - offsetX) / scale;
    const y = (event.clientY - rect.top - offsetY) / scale;

    if (x >= 0 && x <= fieldDimensions.width && y >= 0 && y <= fieldDimensions.height) {
      // Check if clicking on existing point for editing
      const clickedPointIndex = findClickedPoint(event.clientX - rect.left, event.clientY - rect.top, offsetX, offsetY, scale);
      
      if (clickedPointIndex !== -1) {
        setSelectedPointIndex(clickedPointIndex);
      } else {
        // Add new point
        const newPoint = { x, y };
        setPathHistory([...pathHistory, [...customPoints]]);
        setCustomPoints(prev => [...prev, newPoint]);
        setSelectedPointIndex(customPoints.length);
      }
    }
  };

  const handleCanvasMouseMove = (event) => {
    if (!isDrawingCustom || selectedPointIndex === -1) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(canvas.width / fieldDimensions.width, canvas.height / fieldDimensions.height) * 0.8;
    const offsetX = (canvas.width - fieldDimensions.width * scale) / 2;
    const offsetY = (canvas.height - fieldDimensions.height * scale) / 2;

    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    if (event.buttons === 1) { // Left mouse button pressed
      const x = (mouseX - offsetX) / scale;
      const y = (mouseY - offsetY) / scale;

      if (x >= 0 && x <= fieldDimensions.width && y >= 0 && y <= fieldDimensions.height) {
        setCustomPoints(prev => {
          const newPoints = [...prev];
          newPoints[selectedPointIndex] = { x, y };
          return newPoints;
        });
      }
    }
  };

  const handleCanvasMouseUp = () => {
    setSelectedPointIndex(-1);
    setTempLine(null);
  };

  const findClickedPoint = (mouseX, mouseY, offsetX, offsetY, scale) => {
    for (let i = 0; i < customPoints.length; i++) {
      const pointX = offsetX + customPoints[i].x * scale;
      const pointY = offsetY + customPoints[i].y * scale;
      const distance = Math.sqrt((mouseX - pointX) ** 2 + (mouseY - pointY) ** 2);
      if (distance <= 12) { // 12px click radius
        return i;
      }
    }
    return -1;
  };

  const startSimulation = () => {
    if (generatedPath.length === 0) {
      alert('Please generate a path first!');
      return;
    }
    setIsSimulating(true);
    setIsPaused(false);
    setRobotStatus('Starting Mission');
  };

  const pauseSimulation = () => {
    setIsPaused(!isPaused);
    setRobotStatus(isPaused ? 'Irrigating' : 'Paused');
  };

  const stopSimulation = () => {
    setIsSimulating(false);
    setIsPaused(false);
    setCurrentPathIndex(0);
    setCoveredArea([]);
    setRobotStatus('Idle');
    if (generatedPath.length > 0) {
      setRobotPosition(generatedPath[0]);
    }
  };

  const toggleConnection = () => {
    setIsConnected(!isConnected);
    setConnectionStatus(!isConnected ? 'Connected' : 'Disconnected');
  };

  const sendPathToRobot = () => {
    if (!isConnected) {
      alert('Robot not connected!');
      return;
    }
    
    if (generatedPath.length === 0) {
      alert('No path generated!');
      return;
    }

    // Simulate sending path to robot
    alert(`Path with ${generatedPath.length} waypoints sent to robot!`);
    console.log('Sending path to robot:', generatedPath);
  };

  const exportPath = () => {
    const pathData = {
      fieldDimensions,
      fieldShape,
      pathType,
      generatedPath,
      sprinklerRadius,
      timestamp: new Date().toISOString()
    };
    
    const dataStr = JSON.stringify(pathData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `irrigation_path_${Date.now()}.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const clearCustomPath = () => {
    setPathHistory([...pathHistory, [...customPoints]]);
    setCustomPoints([]);
    setGeneratedPath([]);
    setCoveredArea([]);
    setSelectedPointIndex(-1);
  };

  const undoLastAction = () => {
    if (pathHistory.length > 0) {
      const lastState = pathHistory[pathHistory.length - 1];
      setCustomPoints(lastState);
      setPathHistory(pathHistory.slice(0, -1));
      setSelectedPointIndex(-1);
    }
  };

  const deleteSelectedPoint = () => {
    if (selectedPointIndex !== -1) {
      setPathHistory([...pathHistory, [...customPoints]]);
      setCustomPoints(prev => prev.filter((_, index) => index !== selectedPointIndex));
      setSelectedPointIndex(-1);
    }
  };

  const insertPointAfterSelected = () => {
    if (selectedPointIndex !== -1 && selectedPointIndex < customPoints.length - 1) {
      const current = customPoints[selectedPointIndex];
      const next = customPoints[selectedPointIndex + 1];
      const midPoint = {
        x: (current.x + next.x) / 2,
        y: (current.y + next.y) / 2
      };
      
      setPathHistory([...pathHistory, [...customPoints]]);
      setCustomPoints(prev => {
        const newPoints = [...prev];
        newPoints.splice(selectedPointIndex + 1, 0, midPoint);
        return newPoints;
      });
      setSelectedPointIndex(selectedPointIndex + 1);
    }
  };

  const reversePathOrder = () => {
    setPathHistory([...pathHistory, [...customPoints]]);
    setCustomPoints(prev => [...prev].reverse());
    setSelectedPointIndex(-1);
  };

  const optimizePath = () => {
    if (customPoints.length < 3) return;
    
    // Simple path optimization - remove points that are too close together
    const optimized = [customPoints[0]];
    const minDistance = sprinklerRadius * 0.8;
    
    for (let i = 1; i < customPoints.length; i++) {
      const distance = Math.sqrt(
        (customPoints[i].x - optimized[optimized.length - 1].x) ** 2 +
        (customPoints[i].y - optimized[optimized.length - 1].y) ** 2
      );
      
      if (distance >= minDistance || i === customPoints.length - 1) {
        optimized.push(customPoints[i]);
      }
    }
    
    setPathHistory([...pathHistory, [...customPoints]]);
    setCustomPoints(optimized);
    setSelectedPointIndex(-1);
  };

  const smoothPath = () => {
    if (customPoints.length < 4) return;
    
    setPathHistory([...pathHistory, [...customPoints]]);
    const smoothed = generateSmoothCurve(customPoints);
    
    // Sample points from the smooth curve
    const sampledPoints = [];
    const sampleInterval = Math.max(1, Math.floor(smoothed.length / customPoints.length));
    
    for (let i = 0; i < smoothed.length; i += sampleInterval) {
      sampledPoints.push(smoothed[i]);
    }
    
    if (sampledPoints.length > 0) {
      sampledPoints.push(smoothed[smoothed.length - 1]); // Ensure end point is included
      setCustomPoints(sampledPoints);
    }
    
    setSelectedPointIndex(-1);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            🚜 Robotic Sprinkler Irrigation System
          </h1>
          <p className="text-gray-600">
            Automated precision irrigation for efficient water management
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Control Panel */}
          <div className="space-y-6">
            {/* Field Configuration */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5" />
                Field Configuration
              </h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Field Shape</label>
                  <select 
                    value={fieldShape} 
                    onChange={(e) => setFieldShape(e.target.value)}
                    className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="rectangle">Rectangle</option>
                    <option value="circle">Circle</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Width (m)</label>
                    <input
                      type="number"
                      value={fieldDimensions.width}
                      onChange={(e) => setFieldDimensions(prev => ({...prev, width: Number(e.target.value)}))}
                      className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                      min="10"
                      max="200"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Height (m)</label>
                    <input
                      type="number"
                      value={fieldDimensions.height}
                      onChange={(e) => setFieldDimensions(prev => ({...prev, height: Number(e.target.value)}))}
                      className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                      min="10"
                      max="200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Sprinkler Radius (m)</label>
                  <input
                    type="range"
                    min="2"
                    max="8"
                    value={sprinklerRadius}
                    onChange={(e) => setSprinklerRadius(Number(e.target.value))}
                    className="w-full"
                  />
                  <span className="text-sm text-gray-600">{sprinklerRadius}m</span>
                </div>
              </div>
            </div>

            {/* Path Planning */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Path Planning</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Path Type</label>
                  <select 
                    value={pathType} 
                    onChange={(e) => setPathType(e.target.value)}
                    className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="zigzag">Zigzag Pattern</option>
                    <option value="spiral">Spiral Pattern</option>
                    <option value="custom">Custom Path</option>
                  </select>
                </div>

                {pathType === 'custom' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-2">Drawing Mode</label>
                      <select 
                        value={drawingMode} 
                        onChange={(e) => setDrawingMode(e.target.value)}
                        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="point">Point-to-Point</option>
                        <option value="line">Straight Lines</option>
                        <option value="curve">Smooth Curves</option>
                      </select>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setIsDrawingCustom(!isDrawingCustom)}
                        className={`p-2 rounded-lg font-medium text-sm ${
                          isDrawingCustom 
                            ? 'bg-red-500 text-white' 
                            : 'bg-blue-500 text-white hover:bg-blue-600'
                        }`}
                      >
                        {isDrawingCustom ? 'Stop Drawing' : 'Start Drawing'}
                      </button>
                      
                      <button
                        onClick={clearCustomPath}
                        className="p-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 text-sm"
                      >
                        Clear All
                      </button>
                    </div>

                    {isDrawingCustom && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={undoLastAction}
                            disabled={pathHistory.length === 0}
                            className="p-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 text-sm flex items-center justify-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </button>
                          
                          <button
                            onClick={deleteSelectedPoint}
                            disabled={selectedPointIndex === -1}
                            className="p-2 bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 text-sm"
                          >
                            Delete Point
                          </button>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={insertPointAfterSelected}
                            disabled={selectedPointIndex === -1 || selectedPointIndex >= customPoints.length - 1}
                            className="p-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 text-sm"
                          >
                            Insert Point
                          </button>
                          
                          <button
                            onClick={reversePathOrder}
                            disabled={customPoints.length < 2}
                            className="p-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 disabled:opacity-50 text-sm"
                          >
                            Reverse
                          </button>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={optimizePath}
                            disabled={customPoints.length < 3}
                            className="p-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 disabled:opacity-50 text-sm"
                          >
                            Optimize
                          </button>
                          
                          <button
                            onClick={smoothPath}
                            disabled={customPoints.length < 4}
                            className="p-2 bg-cyan-500 text-white rounded-lg hover:bg-cyan-600 disabled:opacity-50 text-sm"
                          >
                            Smooth
                          </button>
                        </div>
                      </div>
                    )}
                    
                    <div className="text-sm text-gray-600 space-y-1">
                      <p>Points: {customPoints.length}</p>
                      {selectedPointIndex !== -1 && (
                        <p className="text-blue-600">Selected: Point {selectedPointIndex + 1}</p>
                      )}
                      {drawingMode === 'curve' && customPoints.length < 4 && (
                        <p className="text-amber-600">Need ≥4 points for curves</p>
                      )}
                    </div>
                  </div>
                )}

                <button
                  onClick={generatePath}
                  className="w-full bg-green-500 text-white p-3 rounded-lg font-medium hover:bg-green-600 transition-colors"
                >
                  Generate Path
                </button>

                {generatedPath.length > 0 && (
                  <div className="text-sm text-gray-600 space-y-1">
                    <p>Path Points: {generatedPath.length}</p>
                    <p>Estimated Time: {Math.round(generatedPath.length * (1000 / (robotSpeed / 10)) / 60000)} min</p>
                  </div>
                )}
              </div>
            </div>

            {/* Robot Control */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Robot Control</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Robot Speed</label>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={robotSpeed}
                    onChange={(e) => setRobotSpeed(Number(e.target.value))}
                    className="w-full"
                  />
                  <span className="text-sm text-gray-600">{robotSpeed}%</span>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={startSimulation}
                    disabled={isSimulating && !isPaused}
                    className="flex-1 bg-green-500 text-white p-2 rounded-lg font-medium hover:bg-green-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    Start
                  </button>
                  <button
                    onClick={pauseSimulation}
                    disabled={!isSimulating}
                    className="flex-1 bg-yellow-500 text-white p-2 rounded-lg font-medium hover:bg-yellow-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Pause className="w-4 h-4" />
                    Pause
                  </button>
                  <button
                    onClick={stopSimulation}
                    className="flex-1 bg-red-500 text-white p-2 rounded-lg font-medium hover:bg-red-600 flex items-center justify-center gap-2"
                  >
                    <Square className="w-4 h-4" />
                    Stop
                  </button>
                </div>

                <button
                  onClick={toggleConnection}
                  className={`w-full p-2 rounded-lg font-medium flex items-center justify-center gap-2 ${
                    isConnected 
                      ? 'bg-green-500 text-white hover:bg-green-600' 
                      : 'bg-gray-500 text-white hover:bg-gray-600'
                  }`}
                >
                  {isConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                  {isConnected ? 'Disconnect' : 'Connect Robot'}
                </button>

                <button
                  onClick={sendPathToRobot}
                  disabled={!isConnected || generatedPath.length === 0}
                  className="w-full bg-blue-500 text-white p-2 rounded-lg font-medium hover:bg-blue-600 disabled:opacity-50"
                >
                  Send Path to Robot
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={exportPath}
                    disabled={generatedPath.length === 0}
                    className="flex-1 bg-purple-500 text-white p-2 rounded-lg font-medium hover:bg-purple-600 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Export
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Simulation Canvas */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Field Simulation</h2>
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={700}
                  height={500}
                  onClick={handleCanvasClick}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  className={`border rounded-lg bg-gray-50 ${isDrawingCustom ? 'cursor-crosshair' : 'cursor-default'}`}
                />
                {isDrawingCustom && (
                  <div className="absolute top-2 left-2 bg-blue-100 text-blue-800 px-3 py-2 rounded-lg text-sm space-y-1">
                    <div className="font-medium">Path Designer Active</div>
                    <div className="text-xs space-y-1">
                      <div>• Click to add waypoints</div>
                      <div>• Click & drag existing points to move</div>
                      <div>• Use tools below for advanced editing</div>
                      {drawingMode === 'curve' && <div>• Minimum 4 points for curves</div>}
                    </div>
                  </div>
                )}
              </div>
              
              {/* Legend */}
              <div className="mt-4 flex flex-wrap gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-red-500 rounded-full"></div>
                  <span>Robot</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 opacity-30 rounded-full"></div>
                  <span>Irrigated Area</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-2 bg-gray-400" style={{borderTop: '1px dashed'}}></div>
                  <span>Planned Path</span>
                </div>
                <div className="flex items-center gap-2">
                  <Circle className="w-4 h-4 text-blue-500" style={{strokeDasharray: '3,3'}} />
                  <span>Spray Range</span>
                </div>
                {pathType === 'custom' && isDrawingCustom && (
                  <>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-blue-500 rounded-full"></div>
                      <span>Waypoints</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-red-500 rounded-full border-2 border-red-500"></div>
                      <span>Selected Point</span>
                    </div>
                    {drawingMode === 'curve' && (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-2 bg-purple-500"></div>
                        <span>Smooth Curve</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Status Dashboard */}
            <div className="mt-6 bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">System Status</h2>
              
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div className="text-center">
                  <div className={`text-2xl font-bold ${isConnected ? 'text-green-500' : 'text-red-500'}`}>
                    {connectionStatus}
                  </div>
                  <div className="text-sm text-gray-600">Connection</div>
                </div>
                
                <div className="text-center">
                  <div className={`text-2xl font-bold ${
                    robotStatus === 'Idle' ? 'text-gray-500' :
                    robotStatus === 'Irrigating' ? 'text-blue-500' :
                    robotStatus === 'Paused' ? 'text-yellow-500' :
                    'text-green-500'
                  }`}>
                    {robotStatus}
                  </div>
                  <div className="text-sm text-gray-600">Robot Status</div>
                </div>
                
                <div className="text-center">
                  <div className={`text-2xl font-bold ${waterLevel > 50 ? 'text-blue-500' : waterLevel > 20 ? 'text-yellow-500' : 'text-red-500'}`}>
                    {waterLevel.toFixed(0)}%
                  </div>
                  <div className="text-sm text-gray-600">Water Level</div>
                </div>
                
                <div className="text-center">
                  <div className={`text-2xl font-bold ${batteryLevel > 50 ? 'text-green-500' : batteryLevel > 20 ? 'text-yellow-500' : 'text-red-500'}`}>
                    {batteryLevel.toFixed(0)}%
                  </div>
                  <div className="text-sm text-gray-600">Battery</div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-gray-600 mb-2">Progress</div>
                  <div className="bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                      style={{width: `${generatedPath.length > 0 ? (currentPathIndex / generatedPath.length) * 100 : 0}%`}}
                    ></div>
                  </div>
                  <div className="text-sm text-gray-600 mt-1">
                    {generatedPath.length > 0 ? `${currentPathIndex}/${generatedPath.length} waypoints` : 'No path generated'}
                  </div>
                </div>
                
                <div>
                  <div className="text-sm text-gray-600 mb-2">Coverage</div>
                  <div className="bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-green-500 h-2 rounded-full transition-all duration-300"
                      style={{width: `${generatedPath.length > 0 ? (coveredArea.length / generatedPath.length) * 100 : 0}%`}}
                    ></div>
                  </div>
                  <div className="text-sm text-gray-600 mt-1">
                    {((coveredArea.length / Math.max(generatedPath.length, 1)) * 100).toFixed(1)}% irrigated
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default IrrigationSystem;
