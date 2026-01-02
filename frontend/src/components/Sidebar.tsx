import React from 'react'

const Sidebar: React.FC = () => {
  return (
    <aside className="fixed left-0 top-16 h-full w-64 bg-white border-r border-gray-200 shadow-sm">
      <div className="p-4">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Editor Tools
        </h2>
        
        {/* Media Section */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            Media
          </h3>
          <div className="space-y-2">
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Add Video
            </button>
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Add Audio
            </button>
          </div>
        </div>

        {/* Timeline Section */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            Timeline
          </h3>
          <div className="space-y-2">
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Zoom In
            </button>
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Zoom Out
            </button>
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Fit to Window
            </button>
          </div>
        </div>

        {/* Effects Section */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            Effects
          </h3>
          <div className="space-y-2">
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Crop
            </button>
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Transform
            </button>
            <button className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-md">
              Visual Effects
            </button>
          </div>
        </div>

        {/* Export Section */}
        <div>
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            Export
          </h3>
          <button className="w-full px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors">
            Export Video
          </button>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar