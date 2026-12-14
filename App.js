
import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, SafeAreaView,
  StatusBar, Modal, Alert
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'ADMIN_TASK_SYSTEM';
const DEADLINE = '18:00';

const initialStudents = [
  { id: '1', name: 'Arun Kumar', email: 'arun@gmail.com' },
  { id: '2', name: 'Priya S', email: 'priya@gmail.com' },
  { id: '3', name: 'Karthik R', email: 'karthik@gmail.com' },
  { id: '4', name: 'Divya M', email: 'divya@gmail.com' },
  { id: '5', name: 'Rahul V', email: 'rahul@gmail.com' },
];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const currentTime = () =>
  new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit'
  });

export default function App() {
  const [students, setStudents] = useState(initialStudents);
  const [tasks, setTasks] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [loaded, setLoaded] = useState(false);

  const [taskModal, setTaskModal] = useState(false);
  const [studentModal, setStudentModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [taskFilter, setTaskFilter] = useState('All');

  const date = today();

  // Load admin data
  useEffect(() => {
    async function loadData() {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (saved) {
          const data = JSON.parse(saved);
          setStudents(data.students || initialStudents);
          setTasks(data.tasks || []);
          setAttendance(data.attendance || {});
        }
      } catch (e) {
        Alert.alert('Error', 'Could not load saved data.');
      } finally {
        setLoaded(true);
      }
    }
    loadData();
  }, []);

  // Save admin data
  useEffect(() => {
    if (!loaded) return;

    AsyncStorage.setItem(
      KEY,
      JSON.stringify({ students, tasks, attendance })
    ).catch(() => Alert.alert('Error', 'Could not save data.'));
  }, [students, tasks, attendance, loaded]);

  // Today's attendance
  const getAttendance = id => attendance[date]?.[id] || 'Not Marked';

  const markAttendance = (id, value) => {
    setAttendance(old => ({
      ...old,
      [date]: {
        ...(old[date] || {}),
        [id]: value
      }
    }));
  };

  // Tasks assigned today
  const todayTasks = tasks.filter(task => task.date === date);

  const getStudentTasks = id =>
    todayTasks.filter(task => task.studentId === id);

  const totalTasks = todayTasks.length;
  const completedTasks = todayTasks.filter(
    task => task.status === 'Completed'
  ).length;
  const pendingTasks = totalTasks - completedTasks;

  const presentCount = students.filter(
    s => getAttendance(s.id) === 'Present'
  ).length;

  const absentCount = students.filter(
    s => getAttendance(s.id) === 'Absent'
  ).length;

  // Add new student
  const addStudent = () => {
    if (!studentName.trim() || !studentEmail.trim()) {
      Alert.alert('Required', 'Enter student name and email.');
      return;
    }

    setStudents(old => [
      ...old,
      {
        id: Date.now().toString(),
        name: studentName.trim(),
        email: studentEmail.trim()
      }
    ]);

    setStudentName('');
    setStudentEmail('');
    setStudentModal(false);
  };

  // Assign task
  const assignTask = () => {
    if (!taskTitle.trim() || !selectedStudent) {
      Alert.alert('Required', 'Enter task title and select a student.');
      return;
    }

    const newTask = {
      id: Date.now().toString(),
      title: taskTitle.trim(),
      description: taskDescription.trim(),
      studentId: selectedStudent,
      date,
      deadline: DEADLINE,
      status: 'Pending',
      completedAt: null,
      verified: false
    };

    setTasks(old => [newTask, ...old]);
    setTaskTitle('');
    setTaskDescription('');
    setSelectedStudent('');
    setTaskModal(false);

    Alert.alert('Success', 'Task assigned successfully.');
  };

  // Admin verifies task completion
  const toggleCompletion = id => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    if (task.status === 'Completed') {
      Alert.alert(
        'Reopen Task',
        'Change this task back to Pending?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reopen',
            onPress: () => {
              setTasks(old =>
                old.map(t =>
                  t.id === id
                    ? {
                        ...t,
                        status: 'Pending',
                        completedAt: null,
                        verified: false
                      }
                    : t
                )
              );
            }
          }
        ]
      );
    } else {
      const time = currentTime();
      const onTime = time <= DEADLINE;

      setTasks(old =>
        old.map(t =>
          t.id === id
            ? {
                ...t,
                status: 'Completed',
                completedAt: time,
                verified: true,
                onTime
              }
            : t
        )
      );
    }
  };

  // Delete task
  const deleteTask = id => {
    Alert.alert('Delete Task', 'Delete this assigned task?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          setTasks(old => old.filter(t => t.id !== id))
      }
    ]);
  };

  const studentNameById = id =>
    students.find(s => s.id === id)?.name || 'Unknown Student';

  const filteredTasks = todayTasks.filter(task => {
    if (taskFilter === 'Pending') return task.status === 'Pending';
    if (taskFilter === 'Completed') return task.status === 'Completed';
    return true;
  });

  const SectionTitle = ({ children }) => (
    <Text style={styles.sectionTitle}>{children}</Text>
  );

  const StatCard = ({ label, value, color }) => (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <Text style={[styles.statNumber, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  const renderStudent = student => {
    const studentTasks = getStudentTasks(student.id);
    const completed = studentTasks.filter(
      t => t.status === 'Completed'
    ).length;

    return (
      <View style={styles.card} key={student.id}>
        <View style={styles.row}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {student.name.charAt(0).toUpperCase()}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{student.name}</Text>
            <Text style={styles.muted}>{student.email}</Text>
            <Text style={styles.muted}>
              Tasks: {completed}/{studentTasks.length} completed
            </Text>
          </View>

          <View style={[
            styles.statusBadge,
            {
              backgroundColor:
                getAttendance(student.id) === 'Present'
                  ? '#DDF5E8'
                  : getAttendance(student.id) === 'Absent'
                  ? '#FCE4E4'
                  : '#F0EFF5'
            }
          ]}>
            <Text style={{
              color:
                getAttendance(student.id) === 'Present'
                  ? '#16834B'
                  : getAttendance(student.id) === 'Absent'
                  ? '#C43B3B'
                  : '#777',
              fontSize: 11,
              fontWeight: 'bold'
            }}>
              {getAttendance(student.id)}
            </Text>
          </View>
        </View>

        <View style={styles.attendanceActions}>
          <TouchableOpacity
            style={styles.presentButton}
            onPress={() => markAttendance(student.id, 'Present')}
          >
            <Text style={styles.buttonText}>✓ Present</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.absentButton}
            onPress={() => markAttendance(student.id, 'Absent')}
          >
            <Text style={styles.absentText}>✕ Absent</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderTask = task => (
    <View style={styles.card} key={task.id}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{task.title}</Text>
          <Text style={styles.muted}>
            Student: {studentNameById(task.studentId)}
          </Text>
          {!!task.description && (
            <Text style={styles.description}>{task.description}</Text>
          )}
        </View>

        <View style={[
          styles.statusBadge,
          {
            backgroundColor:
              task.status === 'Completed' ? '#DDF5E8' : '#FFF1D8'
          }
        ]}>
          <Text style={{
            color: task.status === 'Completed' ? '#16834B' : '#B77916',
            fontWeight: 'bold',
            fontSize: 11
          }}>
            {task.status}
          </Text>
        </View>
      </View>

      <View style={styles.taskInfo}>
        <Text style={styles.muted}>Deadline: {task.deadline}</Text>
        {task.completedAt && (
          <Text style={styles.muted}>
            Completed at: {task.completedAt}
            {' '}({task.onTime ? 'On time' : 'Late'})
          </Text>
        )}
      </View>

      <View style={styles.attendanceActions}>
        <TouchableOpacity
          style={[
            styles.completeButton,
            task.status === 'Completed' && styles.reopenButton
          ]}
          onPress={() => toggleCompletion(task.id)}
        >
          <Text style={styles.buttonText}>
            {task.status === 'Completed'
              ? '↻ Reopen Task'
              : '✓ Verify & Complete'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => deleteTask(task.id)}>
          <Text style={styles.deleteText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderDashboard = () => (
    <>
      <View style={styles.welcomeCard}>
        <Text style={styles.welcomeSmall}>ADMIN CONTROL PANEL</Text>
        <Text style={styles.welcomeTitle}>Team Overview 👋</Text>
        <Text style={styles.welcomeSubtitle}>
          Monitor student attendance and daily tasks.
        </Text>
        <Text style={styles.deadline}>
          DAILY DEADLINE: 6:00 PM
        </Text>
      </View>

      <View style={styles.statsGrid}>
        <StatCard label="Students" value={students.length} color="#6657D9" />
        <StatCard label="Present" value={presentCount} color="#219B70" />
        <StatCard label="Absent" value={absentCount} color="#E5484D" />
        <StatCard label="Not Marked" value={
          students.length - presentCount - absentCount
        } color="#888" />
        <StatCard label="Completed Tasks" value={completedTasks} color="#219B70" />
        <StatCard label="Pending Tasks" value={pendingTasks} color="#E69A24" />
      </View>

      <View style={styles.card}>
        <SectionTitle>Today's Task Progress</SectionTitle>
        <Text style={styles.progressText}>
          {totalTasks
            ? Math.round(completedTasks / totalTasks * 100)
            : 0}% completed
        </Text>
        <View style={styles.progressTrack}>
          <View style={[
            styles.progressFill,
            {
              width: `${
                totalTasks ? completedTasks / totalTasks * 100 : 0
              }%`
            }
          ]} />
        </View>
        <Text style={styles.muted}>
          {completedTasks} completed out of {totalTasks} assigned tasks.
        </Text>
      </View>

      <SectionTitle>Quick Actions</SectionTitle>
      <View style={styles.quickActions}>
        <TouchableOpacity
          style={styles.quickButton}
          onPress={() => setTaskModal(true)}
        >
          <Text style={styles.quickIcon}>＋</Text>
          <Text style={styles.quickText}>Assign Task</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickButton}
          onPress={() => setStudentModal(true)}
        >
          <Text style={styles.quickIcon}>♙</Text>
          <Text style={styles.quickText}>Add Student</Text>
        </TouchableOpacity>
      </View>

      <SectionTitle>Recent Tasks</SectionTitle>
      {todayTasks.length
        ? todayTasks.slice(0, 4).map(renderTask)
        : <Text style={styles.empty}>No tasks assigned today.</Text>}
    </>
  );

  const renderStudents = () => (
    <>
      <View style={styles.pageHeader}>
        <SectionTitle>Student Management</SectionTitle>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => setStudentModal(true)}
        >
          <Text style={styles.buttonText}>+ Add Student</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.muted}>
        Mark attendance separately for each student.
      </Text>
      {students.map(renderStudent)}
    </>
  );

  const renderTasks = () => (
    <>
      <View style={styles.pageHeader}>
        <SectionTitle>Task Management</SectionTitle>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => setTaskModal(true)}
        >
          <Text style={styles.buttonText}>+ Assign</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.muted}>
        Review each student's work and verify completion.
      </Text>

      <View style={styles.filters}>
        {['All', 'Pending', 'Completed'].map(item => (
          <TouchableOpacity
            key={item}
            onPress={() => setTaskFilter(item)}
            style={[
              styles.filterButton,
              taskFilter === item && styles.activeFilter
            ]}
          >
            <Text style={[
              styles.filterText,
              taskFilter === item && { color: '#FFF' }
            ]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {filteredTasks.length
        ? filteredTasks.map(renderTask)
        : <Text style={styles.empty}>No tasks found.</Text>}
    </>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#F7F7FC" barStyle="dark-content" />

      <View style={styles.topBar}>
        <View>
          <Text style={styles.brand}>TASKTRACK ADMIN</Text>
          <Text style={styles.topSubtitle}>Student Monitoring System</Text>
        </View>
        <View style={styles.adminAvatar}>
          <Text style={styles.avatarText}>A</Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'Dashboard' && renderDashboard()}
        {activeTab === 'Students' && renderStudents()}
        {activeTab === 'Tasks' && renderTasks()}
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        {[
          { name: 'Dashboard', icon: '▦' },
          { name: 'Students', icon: '♙' },
          { name: 'Tasks', icon: '☷' }
        ].map(item => (
          <TouchableOpacity
            key={item.name}
            style={styles.navItem}
            onPress={() => setActiveTab(item.name)}
          >
            <Text style={[
              styles.navIcon,
              activeTab === item.name && styles.activeNav
            ]}>{item.icon}</Text>
            <Text style={[
              styles.navLabel,
              activeTab === item.name && styles.activeNav
            ]}>{item.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Assign Task Modal */}
      <Modal
        visible={taskModal}
        transparent
        animationType="slide"
        onRequestClose={() => setTaskModal(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Assign New Task</Text>

            <Text style={styles.label}>Task Title *</Text>
            <TextInput
              style={styles.input}
              placeholder="Example: Complete Java project"
              value={taskTitle}
              onChangeText={setTaskTitle}
            />

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={styles.input}
              placeholder="Task instructions"
              value={taskDescription}
              onChangeText={setTaskDescription}
            />

            <Text style={styles.label}>Select Student *</Text>
            <ScrollView style={{ maxHeight: 160 }}>
              {students.map(student => (
                <TouchableOpacity
                  key={student.id}
                  style={[
                    styles.studentChoice,
                    selectedStudent === student.id && styles.selectedChoice
                  ]}
                  onPress={() => setSelectedStudent(student.id)}
                >
                  <Text style={{
                    color: selectedStudent === student.id ? '#6657D9' : '#333'
                  }}>
                    {selectedStudent === student.id ? '✓ ' : ''}
                    {student.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.muted}>Daily deadline: 6:00 PM</Text>

            <TouchableOpacity style={styles.primaryButton}
              onPress={assignTask}>
              <Text style={styles.buttonText}>Assign Task</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setTaskModal(false)}>
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Student Modal */}
      <Modal
        visible={studentModal}
        transparent
        animationType="slide"
        onRequestClose={() => setStudentModal(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Add Student</Text>

            <Text style={styles.label}>Student Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter full name"
              value={studentName}
              onChangeText={setStudentName}
            />

            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="student@email.com"
              value={studentEmail}
              onChangeText={setStudentEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <TouchableOpacity style={styles.primaryButton}
              onPress={addStudent}>
              <Text style={styles.buttonText}>Save Student</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setStudentModal(false)}>
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7FC' },
  topBar: {
    padding: 18, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#FFF'
  },
  brand: { color: '#6657D9', fontWeight: 'bold', fontSize: 15 },
  topSubtitle: { color: '#999', fontSize: 11, marginTop: 3 },
  adminAvatar: {
    backgroundColor: '#E8E3FF', width: 42, height: 42,
    borderRadius: 22, alignItems: 'center', justifyContent: 'center'
  },
  content: { padding: 16, paddingBottom: 25 },
  welcomeCard: {
    backgroundColor: '#6657D9', borderRadius: 18,
    padding: 20, marginBottom: 17
  },
  welcomeSmall: { color: '#E5DEFF', fontSize: 11, fontWeight: 'bold' },
  welcomeTitle: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: 9 },
  welcomeSubtitle: { color: '#E5DEFF', fontSize: 13, marginTop: 6 },
  deadline: {
    color: '#FFF', marginTop: 18, fontSize: 12,
    fontWeight: 'bold', backgroundColor: '#5141BC',
    padding: 10, borderRadius: 8, alignSelf: 'flex-start'
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statCard: {
    width: '48%', backgroundColor: '#FFF',
    padding: 15, borderRadius: 13, borderLeftWidth: 4
  },
  statNumber: { fontSize: 25, fontWeight: 'bold' },
  statLabel: { color: '#888', fontSize: 12, marginTop: 5 },
  card: {
    backgroundColor: '#FFF', borderRadius: 14,
    padding: 15, marginTop: 12, elevation: 1
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 42, height: 42, borderRadius: 22,
    backgroundColor: '#EAE6FF', alignItems: 'center', justifyContent: 'center'
  },
  avatarText: { color: '#6657D9', fontWeight: 'bold', fontSize: 18 },
  name: { color: '#25243B', fontWeight: 'bold', fontSize: 14 },
  muted: { color: '#999', fontSize: 11, marginTop: 5 },
  sectionTitle: {
    color: '#25243B', fontSize: 17,
    fontWeight: 'bold', marginVertical: 12
  },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8 },
  attendanceActions: {
    flexDirection: 'row', alignItems: 'center',
    gap: 10, marginTop: 14
  },
  presentButton: {
    flex: 1, backgroundColor: '#219B70',
    padding: 11, alignItems: 'center', borderRadius: 9
  },
  absentButton: {
    flex: 1, backgroundColor: '#FCE4E4',
    padding: 11, alignItems: 'center', borderRadius: 9
  },
  buttonText: { color: '#FFF', fontSize: 12, fontWeight: 'bold' },
  absentText: { color: '#C43B3B', fontSize: 12, fontWeight: 'bold' },
  description: { color: '#777', fontSize: 12, marginTop: 8 },
  taskInfo: {
    borderTopWidth: 1, borderTopColor: '#EEE',
    marginTop: 12, paddingTop: 10
  },
  completeButton: {
    flex: 1, backgroundColor: '#219B70',
    padding: 11, borderRadius: 9, alignItems: 'center'
  },
  reopenButton: { backgroundColor: '#6657D9' },
  deleteText: { color: '#E5484D', fontWeight: 'bold', padding: 8 },
  progressText: { color: '#6657D9', fontWeight: 'bold', marginTop: 5 },
  progressTrack: {
    height: 9, backgroundColor: '#ECEAF6',
    borderRadius: 10, overflow: 'hidden', marginVertical: 12
  },
  progressFill: { height: 9, backgroundColor: '#219B70' },
  quickActions: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  quickButton: {
    flex: 1, backgroundColor: '#FFF',
    borderRadius: 13, padding: 17, alignItems: 'center'
  },
  quickIcon: { fontSize: 24, color: '#6657D9' },
  quickText: { color: '#333', fontSize: 12, fontWeight: 'bold', marginTop: 8 },
  pageHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center'
  },
  primaryButton: {
    backgroundColor: '#6657D9', padding: 12,
    borderRadius: 9, alignItems: 'center', marginTop: 12
  },
  filters: { flexDirection: 'row', gap: 9, marginVertical: 16 },
  filterButton: {
    backgroundColor: '#EAE9F3', paddingHorizontal: 17,
    paddingVertical: 9, borderRadius: 20
  },
  activeFilter: { backgroundColor: '#6657D9' },
  filterText: { color: '#777', fontSize: 12, fontWeight: 'bold' },
  empty: { color: '#999', textAlign: 'center', padding: 30 },
  bottomNav: {
    flexDirection: 'row', backgroundColor: '#FFF',
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEE'
  },
  navItem: { flex: 1, alignItems: 'center', gap: 3 },
  navIcon: { fontSize: 21, color: '#999' },
  navLabel: { fontSize: 10, color: '#999' },
  activeNav: { color: '#6657D9', fontWeight: 'bold' },
  overlay: {
    flex: 1, justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)'
  },
  modal: {
    backgroundColor: '#FFF', borderTopLeftRadius: 22,
    borderTopRightRadius: 22, padding: 22, maxHeight: '90%'
  },
  modalTitle: {
    fontSize: 21, fontWeight: 'bold',
    color: '#25243B', marginBottom: 15
  },
  label: { color: '#444', fontSize: 12, fontWeight: 'bold', marginTop: 12, marginBottom: 7 },
  input: {
    borderWidth: 1, borderColor: '#E5E5ED',
    borderRadius: 9, padding: 12, color: '#222'
  },
  studentChoice: {
    padding: 12, borderWidth: 1,
    borderColor: '#EEE', borderRadius: 8, marginBottom: 7
  },
  selectedChoice: { borderColor: '#6657D9', backgroundColor: '#F0EDFF' },
  cancel: { textAlign: 'center', color: '#888', padding: 15 }
});
