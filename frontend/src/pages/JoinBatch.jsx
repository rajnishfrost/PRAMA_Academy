import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { studentApi } from '../lib/api'
import { useAuth } from '../lib/AuthContext'
import { useStudentAuth } from '../lib/StudentAuthContext'

// Landing page for a batch invite link: /join/:token
// - Logged-in student  -> joined to the batch automatically.
// - Not logged in      -> sent to Sign up (with a Sign in option); after
//                         signing up / in they come back here and are joined.
// - Expired link       -> message.
export default function JoinBatch() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { user: staff } = useAuth()
  const { student, setStudent, loading: authLoading } = useStudentAuth()

  const [batch, setBatch] = useState(null)
  const [linkError, setLinkError] = useState('')
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null) // 'joined' | 'already'

  useEffect(() => {
    studentApi.get(`/join/${encodeURIComponent(token)}`)
      .then((d) => setBatch(d.batch))
      .catch((e) => setLinkError(e.message))
      .finally(() => setLoading(false))
  }, [token])

  // Auto-join once we know the link is valid and who is signed in
  const tried = useRef(false)
  useEffect(() => {
    if (loading || authLoading || linkError || !batch || staff) return
    if (!student) {
      navigate('/signup', { replace: true, state: { from: `/join/${token}`, invite: batch.name } })
      return
    }
    if (!tried.current) {
      tried.current = true
      join()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, authLoading, linkError, batch, staff, student])

  const join = async () => {
    setError('')
    setJoining(true)
    try {
      const d = await studentApi.post(`/join/${encodeURIComponent(token)}`, {})
      setStudent(d.student)
      setDone(d.alreadyMember ? 'already' : 'joined')
    } catch (e) {
      setError(e.message)
    } finally {
      setJoining(false)
    }
  }

  const here = `/join/${token}`

  let body
  if (loading || authLoading) {
    body = <p className="text-gray-500 text-center">Loading...</p>
  } else if (linkError) {
    body = (
      <div className="text-center">
        <h1 className="text-xl font-bold text-gray-900 mb-2">Link not available</h1>
        <p className="text-sm text-gray-500">{linkError}</p>
        <Link to="/contact" className="inline-block mt-5 text-primary font-medium hover:underline">Contact us</Link>
      </div>
    )
  } else {
    body = (
      <>
        <p className="text-primary font-semibold text-xs tracking-wider uppercase mb-2 text-center">You're invited to join</p>
        <h1 className="text-2xl font-bold text-gray-900 text-center">{batch.name}</h1>
        {batch.description && <p className="text-sm text-gray-500 text-center mt-2">{batch.description}</p>}
        {batch.courses?.length > 0 && (
          <p className="text-xs text-gray-500 text-center mt-3">Courses: {batch.courses.join(', ')}</p>
        )}

        <div className="mt-6">
          {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}

          {done ? (
            <div className="text-center">
              <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">
                {done === 'joined' ? `You've joined ${batch.name}. All tools and homework are now unlocked.` : `You're already in ${batch.name}.`}
              </p>
              <div className="flex justify-center gap-3 mt-5">
                <button onClick={() => navigate('/homework')} className="bg-primary hover:bg-primary-dark text-white text-sm font-semibold px-5 py-2.5 rounded-lg">Go to Homework</button>
                <button onClick={() => navigate('/tools')} className="border border-gray-300 text-gray-700 text-sm font-medium px-5 py-2.5 rounded-lg hover:bg-gray-50">Tools</button>
              </div>
            </div>
          ) : staff ? (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 text-center">
              You're signed in as staff ({staff.name}). Invite links are for students — sign out and sign in with a student account to join.
            </p>
          ) : student ? (
            error ? (
              <div className="text-center">
                <Link to="/contact" className="text-primary font-medium hover:underline">Contact us</Link>
              </div>
            ) : (
              <p className="text-sm text-gray-500 text-center">{joining ? 'Adding you to the batch...' : 'Please wait...'}</p>
            )
          ) : (
            <>
              <p className="text-sm text-gray-600 text-center mb-4">Please sign in to join this batch.</p>
              <Link to="/login" state={{ from: here }}
                className="block text-center w-full bg-primary hover:bg-primary-dark text-white font-semibold py-2.5 rounded-lg transition-colors">
                Sign in
              </Link>
              <p className="text-sm text-gray-500 text-center mt-4">
                New here?{' '}
                <Link to="/signup" state={{ from: here }} className="text-primary font-medium hover:underline">Create an account</Link>
              </p>
            </>
          )}
        </div>
      </>
    )
  }

  return (
    <section className="min-h-screen flex items-center justify-center bg-gray-50 px-4 pt-28 pb-16">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
        {body}
      </div>
    </section>
  )
}
