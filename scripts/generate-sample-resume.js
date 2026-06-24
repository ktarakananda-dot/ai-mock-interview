const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

const outputPath = path.join(__dirname, "..", "sample-resume.pdf");
const doc = new PDFDocument({ margin: 50 });

doc.pipe(fs.createWriteStream(outputPath));

// Header
doc.fontSize(24).font("Helvetica-Bold").text("Alex Johnson", { align: "center" });
doc.fontSize(12).font("Helvetica").text("alex.johnson@email.com | (555) 123-4567 | github.com/alexjohnson", { align: "center" });
doc.moveDown(0.5);
doc.fontSize(10).text("San Francisco, CA", { align: "center" });
doc.moveDown(1);

// Summary
doc.fontSize(14).font("Helvetica-Bold").text("Professional Summary");
doc.moveDown(0.3);
doc.fontSize(10).font("Helvetica").text(
  "Machine Learning Engineer with 4+ years of experience building and deploying production ML systems. " +
  "Specialized in NLP, LLMs, and recommendation systems. Passionate about MLOps and building scalable " +
  "training pipelines. Strong background in deep learning with PyTorch and TensorFlow."
);
doc.moveDown(1);

// Experience
doc.fontSize(14).font("Helvetica-Bold").text("Experience");
doc.moveDown(0.5);

doc.fontSize(11).font("Helvetica-Bold").text("Senior ML Engineer");
doc.fontSize(10).font("Helvetica").text("TechCorp AI | San Francisco, CA | Jan 2022 – Present");
doc.moveDown(0.2);
doc.fontSize(10).text(
  "• Led development of a RAG-based document Q&A system using LangChain, Pinecone, and GPT-4\n" +
  "• Implemented HNSW indexing strategy resulting in 40% faster retrieval times\n" +
  "• Built automated ML training pipelines with Kubeflow, reducing model iteration cycle from 2 weeks to 3 days\n" +
  "• Deployed BERT-based text classification models serving 100K+ requests/day on Kubernetes\n" +
  "• Designed A/B testing framework for model evaluation with statistical significance testing"
);
doc.moveDown(0.5);

doc.fontSize(11).font("Helvetica-Bold").text("ML Engineer");
doc.fontSize(10).font("Helvetica").text("DataMind Inc. | Remote | Jun 2019 – Dec 2021");
doc.moveDown(0.2);
doc.fontSize(10).text(
  "• Developed recommendation system using collaborative filtering and matrix factorization, improving CTR by 25%\n" +
  "• Created feature engineering pipeline processing 5TB+ of user interaction data daily\n" +
  "• Implemented real-time model monitoring with drift detection using Evidently AI\n" +
  "• Built REST API endpoints for model inference using FastAPI with <100ms latency\n" +
  "• Optimized PyTorch model inference with ONNX Runtime, achieving 3x speedup"
);
doc.moveDown(1);

// Education
doc.fontSize(14).font("Helvetica-Bold").text("Education");
doc.moveDown(0.3);
doc.fontSize(11).font("Helvetica-Bold").text("M.S. Computer Science (Machine Learning)");
doc.fontSize(10).font("Helvetica").text("Stanford University | 2017 – 2019");
doc.moveDown(0.2);
doc.fontSize(10).text(
  "• Thesis: \"Efficient Attention Mechanisms for Long-Document Understanding\"\n" +
  "• GPA: 3.9/4.0 | Graduate Research Assistant at Stanford NLP Group"
);
doc.moveDown(0.5);
doc.fontSize(11).font("Helvetica-Bold").text("B.S. Computer Science");
doc.fontSize(10).font("Helvetica").text("UC Berkeley | 2013 – 2017 | GPA: 3.8/4.0");
doc.moveDown(1);

// Projects
doc.fontSize(14).font("Helvetica-Bold").text("Projects");
doc.moveDown(0.5);

doc.fontSize(11).font("Helvetica-Bold").text("ChatDoc – Multi-Modal RAG System");
doc.fontSize(10).font("Helvetica").text("Technologies: LangChain, ChromaDB, GPT-4, Whisper, Streamlit");
doc.moveDown(0.1);
doc.fontSize(10).text(
  "• Built a document Q&A system supporting PDF, images, and audio inputs\n" +
  "• Implemented hybrid search (dense + sparse) for improved retrieval accuracy\n" +
  "• Achieved 92% answer accuracy on domain-specific technical documentation"
);
doc.moveDown(0.5);

doc.fontSize(11).font("Helvetica-Bold").text("ML Model Serving Platform");
doc.fontSize(10).font("Helvetica").text("Technologies: PyTorch, FastAPI, Docker, Kubernetes, Prometheus");
doc.moveDown(0.1);
doc.fontSize(10).text(
  "• Open-source platform for deploying ML models with automatic scaling and monitoring\n" +
  "• 2,500+ GitHub stars | Used by 3 companies in production"
);
doc.moveDown(1);

// Skills
doc.fontSize(14).font("Helvetica-Bold").text("Technical Skills");
doc.moveDown(0.3);
doc.fontSize(10).font("Helvetica").text(
  "Languages: Python, TypeScript, SQL, C++\n" +
  "ML/DL: PyTorch, TensorFlow, scikit-learn, LangChain, Hugging Face, ONNX\n" +
  "MLOps: Docker, Kubernetes, Kubeflow, MLflow, Airflow, Evidently AI\n" +
  "Cloud: AWS (SageMaker, ECS, S3), GCP (Vertex AI)\n" +
  "Databases: PostgreSQL, Pinecone, Redis, BigQuery\n" +
  "Other: Git, CI/CD, REST APIs, GraphQL, Agile/Scrum"
);
doc.moveDown(1);

// Publications
doc.fontSize(14).font("Helvetica-Bold").text("Publications");
doc.moveDown(0.3);
doc.fontSize(10).font("Helvetica").text(
  "1. Johnson, A. et al. \"Efficient Sparse Attention for Long-Document NLP.\" NeurIPS 2023.\n" +
  "2. Johnson, A. et al. \"Benchmarking Retrieval-Augmented Generation Pipelines.\" ICML 2024 Workshop."
);

doc.end();

console.log(`Sample resume created at: ${outputPath}`);
