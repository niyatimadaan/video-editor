import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ProjectList from './pages/ProjectList'
import Editor from './pages/Editor'

function App() {
  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<ProjectList />} />
          <Route path="/editor/:projectId?" element={<Editor />} />
        </Routes>
      </Layout>
    </Router>
  )
}

export default App