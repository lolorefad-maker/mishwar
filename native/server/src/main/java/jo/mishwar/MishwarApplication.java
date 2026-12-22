package jo.mishwar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class MishwarApplication {
    public static void main(String[] args) { SpringApplication.run(MishwarApplication.class, args); }
}
